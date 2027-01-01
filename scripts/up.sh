#!/bin/sh
# Bring up the local Red Rover application stack. Charts come from the sibling GitOps catalog.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
RED_ROVER_ROOT="${RED_ROVER_ROOT:-$(CDPATH= cd -- "$ROOT/.." && pwd)}"
CLUSTER_NAME="${CLUSTER_NAME:-red-rover}"
HUB_DIR="${HUB_DIR:-$RED_ROVER_ROOT/red-rover-hub}"
GRAPH_DIR="${GRAPH_DIR:-$RED_ROVER_ROOT/red-rover-graph}"
HARNESS_DIR="${HARNESS_DIR:-$RED_ROVER_ROOT/red-rover-agent-harness}"
RBAC_DIR="${RBAC_DIR:-$RED_ROVER_ROOT/red-rover-rbac}"
FOUNDATION_DIR="${FOUNDATION_DIR:-$RED_ROVER_ROOT/red-rover-foundation}"
GITOPS_DIR="${GITOPS_DIR:-$RED_ROVER_ROOT/red-rover-gitops}"
ISSUER_URL="http://keycloak.identity.svc:8080/realms/red-rover"
JWKS_URL="${ISSUER_URL}/protocol/openid-connect/certs"
RBAC_URL="http://rbac.foundations.svc:8080"

"$ROOT/scripts/require.sh"

export HUB_CORPUS="${HUB_CORPUS:-$HUB_DIR/corpus}"
export CLUSTER_NAME
export GITOPS_DIR

if [ ! -f "$GITOPS_DIR/versions.yaml" ]; then
  echo "missing sibling GitOps checkout at $GITOPS_DIR" >&2
  exit 1
fi

echo "==> host services: MinIO and admin"
docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" up -d --build minio admin
docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" run --rm minio-seed

echo "==> kubernetes cluster"
published_ports="$(docker inspect "k3d-${CLUSTER_NAME}-serverlb" --format '{{json .HostConfig.PortBindings}}' 2>/dev/null || true)"
need_recreate=0
if k3d cluster list | awk 'NR>1 {print $1}' | grep -qx "$CLUSTER_NAME"; then
  if ! printf '%s' "$published_ports" | grep -q '"HostPort":"8085"' \
    || ! printf '%s' "$published_ports" | grep -q '"HostPort":"8088"' \
    || ! printf '%s' "$published_ports" | grep -q '"HostPort":"8084"' \
    || ! printf '%s' "$published_ports" | grep -q '"HostPort":"3000"'; then
    echo "recreating ${CLUSTER_NAME} so foundation, Keycloak, RBAC, and Grafana host ports are published"
    need_recreate=1
  fi
  if [ "$need_recreate" -eq 1 ]; then
    k3d cluster delete "$CLUSTER_NAME"
    k3d cluster create --config "$ROOT/cluster/k3d.yaml"
  else
    k3d cluster start "$CLUSTER_NAME"
    k3d kubeconfig merge "$CLUSTER_NAME" --kubeconfig-switch-context >/dev/null
  fi
else
  k3d cluster create --config "$ROOT/cluster/k3d.yaml"
fi

echo "==> wait for Kubernetes API"
i=0
until kubectl get --raw /readyz >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "Kubernetes API did not become ready at $(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')" >&2
    exit 1
  fi
  sleep 2
done

echo "==> wait for cluster DNS"
kubectl -n kube-system rollout status deployment/coredns --timeout=120s
hosts="$(kubectl -n kube-system get configmap coredns -o jsonpath='{.data.NodeHosts}')"
if ! printf '%s\n' "$hosts" | grep -q 'host.k3d.internal'; then
  gateway="$(docker inspect "k3d-${CLUSTER_NAME}-server-0" --format '{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}')"
  node_ip="$(docker inspect "k3d-${CLUSTER_NAME}-server-0" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}')"
  lb_ip="$(docker inspect "k3d-${CLUSTER_NAME}-serverlb" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}')"
  kubectl -n kube-system patch configmap coredns --type merge -p "{\"data\":{\"NodeHosts\":\"${gateway} host.k3d.internal\\n${lb_ip} k3d-${CLUSTER_NAME}-serverlb\\n${node_ip} k3d-${CLUSTER_NAME}-server-0\\n\"}}"
fi

echo "==> namespaces, ClickHouse, and local config"
kubectl apply -k "$ROOT/cluster"
"$ROOT/scripts/apply-inference-secret.sh"

echo "==> wait for ClickHouse"
kubectl -n data rollout restart statefulset/clickhouse-data
kubectl -n data rollout status statefulset/clickhouse-data --timeout=180s

echo "==> ClickHouse migrations"
kubectl -n data delete job clickhouse-migrate --ignore-not-found
kubectl apply -k "$ROOT/cluster/clickhouse"
kubectl -n data wait --for=condition=complete job/clickhouse-migrate --timeout=180s

echo "==> GitOps charts"
"$ROOT/scripts/install-charts.sh"

echo "==> RBAC"
docker build -f "$RBAC_DIR/deploy/docker/Dockerfile" -t red-rover/rbac:local "$RBAC_DIR"
"$ROOT/scripts/import-image.sh" red-rover/rbac:local
kubectl apply -k "$ROOT/cluster/rbac"
kubectl -n foundations rollout restart deployment/rbac
kubectl -n foundations rollout status deployment/rbac --timeout=180s

echo "==> build and deploy graph"
"$GRAPH_DIR/scripts/local-build.sh"

echo "==> build and deploy harness"
"$HARNESS_DIR/scripts/local-build.sh"

echo "==> build and deploy document hub"
docker build -f "$HUB_DIR/deploy/docker/Dockerfile" -t red-rover/document-hub:local "$HUB_DIR"
"$ROOT/scripts/import-image.sh" red-rover/document-hub:local
kubectl apply -k "$ROOT/cluster/hub"
kubectl -n foundations rollout restart deployment/document-hub
kubectl -n foundations rollout status deployment/document-hub --timeout=180s

echo "==> build and deploy foundation"
docker build -f "$FOUNDATION_DIR/deploy/docker/Dockerfile" -t red-rover/foundation:local "$FOUNDATION_DIR"
"$ROOT/scripts/import-image.sh" red-rover/foundation:local
kubectl apply -k "$ROOT/cluster/foundation"
kubectl -n foundations rollout restart deployment/foundation
kubectl -n foundations rollout status deployment/foundation --timeout=180s

echo "==> project the seed lake"
kubectl -n foundations rollout status deployment/projector --timeout=180s
kubectl -n foundations rollout status deployment/semantic-runtime --timeout=180s
kubectl -n foundations rollout status deployment/semantic-gateway --timeout=180s
kubectl -n foundations exec deploy/projector -- python -c "import urllib.request; urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/project', method='POST'))"
kubectl -n foundations exec deploy/semantic-runtime -- python -c "import json,urllib.request; products=json.load(urllib.request.urlopen('http://document-hub.foundations.svc:4177/v1/status'))['products'];
[urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/recompute', data=json.dumps({'productId': product}).encode(), headers={'content-type':'application/json'}, method='POST')) for product in products]"

echo "==> wait for foundation"
i=0
until curl -fsS http://127.0.0.1:8085/readyz >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "foundation /readyz did not become ready at http://127.0.0.1:8085/readyz" >&2
    kubectl -n foundations get pods || true
    exit 1
  fi
  sleep 5
done

echo "==> enable auth on hub, gateway, and harness"
kubectl -n foundations set env deployment/document-hub REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=document-hub
kubectl -n foundations set env deployment/semantic-gateway REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=semantic-gateway
kubectl -n foundations set env deployment/harness REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=agent-harness
for deploy in registry session orchestrator worker; do
  kubectl -n foundations set env "deployment/${deploy}" REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=agent-harness
done
kubectl -n foundations rollout status deployment/document-hub --timeout=180s
kubectl -n foundations rollout status deployment/semantic-gateway --timeout=180s
kubectl -n foundations rollout status deployment/harness --timeout=180s
for deploy in registry session orchestrator worker; do
  kubectl -n foundations rollout status "deployment/${deploy}" --timeout=180s
done

"$ROOT/scripts/check-namespaces.sh"

echo
echo "Local environment is up."
echo "  Foundation   http://127.0.0.1:8085"
echo "  Admin        http://127.0.0.1:4180"
echo "  Document hub http://127.0.0.1:4177"
echo "  Harness      http://127.0.0.1:8080"
echo "  Gateway      http://127.0.0.1:8081"
echo "  Keycloak     http://127.0.0.1:8088  (admin / local-keycloak-admin)"
echo "  RBAC         http://127.0.0.1:8084"
echo "  LiteLLM      http://127.0.0.1:4000"
echo "  MinIO        http://127.0.0.1:9001  (local-access / local-secret)"
echo "  Grafana      http://127.0.0.1:3000  (admin / local-grafana-admin)"
echo "  Prometheus   http://127.0.0.1:9090"
echo
echo "Create the Keycloak admin credentials and the first Red Rover admin by hand:"
echo "  $ROOT/.docs/setup/keycloak-admin.md"
echo
echo "Add Bedrock, Anthropic, or OpenAI credentials to .env, then rerun ./scripts/up.sh."
