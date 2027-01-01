#!/bin/sh
# Bring up the local Red Rover development environment.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
RED_ROVER_ROOT="${RED_ROVER_ROOT:-$(CDPATH= cd -- "$ROOT/.." && pwd)}"
CLUSTER_NAME="${CLUSTER_NAME:-red-rover}"
HUB_DIR="${HUB_DIR:-$RED_ROVER_ROOT/red-rover-hub}"
GRAPH_DIR="${GRAPH_DIR:-$RED_ROVER_ROOT/red-rover-graph}"
HARNESS_DIR="${HARNESS_DIR:-$RED_ROVER_ROOT/red-rover-agent-harness}"
RBAC_DIR="${RBAC_DIR:-$RED_ROVER_ROOT/red-rover-rbac}"
AUTH="${AUTH:-false}"
ISSUER_URL="http://keycloak.identity.svc:8080/realms/red-rover"
JWKS_URL="${ISSUER_URL}/protocol/openid-connect/certs"
RBAC_URL="http://rbac.foundations.svc:8080"

"$ROOT/scripts/require.sh"

export HUB_CORPUS="${HUB_CORPUS:-$HUB_DIR/corpus}"
export CLUSTER_NAME
export AUTH

echo "==> host services: MinIO and admin"
docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" up -d --build minio admin
docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" run --rm minio-seed

echo "==> kubernetes cluster"
published_ports="$(docker inspect "k3d-${CLUSTER_NAME}-serverlb" --format '{{json .HostConfig.PortBindings}}' 2>/dev/null || true)"
need_recreate=0
if k3d cluster list | awk 'NR>1 {print $1}' | grep -qx "$CLUSTER_NAME"; then
  if ! printf '%s' "$published_ports" | grep -q '"HostPort":"3000"'; then
    echo "recreating ${CLUSTER_NAME} so Grafana and Prometheus host ports are published"
    need_recreate=1
  fi
  if [ "$AUTH" = "true" ]; then
    if ! printf '%s' "$published_ports" | grep -q '"HostPort":"8088"' || ! printf '%s' "$published_ports" | grep -q '"HostPort":"8084"'; then
      echo "recreating ${CLUSTER_NAME} so Keycloak and RBAC host ports are published"
      need_recreate=1
    fi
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

echo "==> namespaces, ClickHouse, and LiteLLM config"
kubectl apply -k "$ROOT/cluster"
"$ROOT/scripts/apply-inference-secret.sh"

echo "==> wait for ClickHouse"
# users.xml is mounted with subPath, so a ConfigMap change needs a restart.
kubectl -n data rollout restart statefulset/clickhouse-data
kubectl -n data rollout status statefulset/clickhouse-data --timeout=180s

echo "==> ClickHouse migrations"
kubectl -n data delete job clickhouse-migrate --ignore-not-found
kubectl apply -k "$ROOT/cluster/clickhouse"
kubectl -n data wait --for=condition=complete job/clickhouse-migrate --timeout=180s

if [ "$AUTH" = "true" ]; then
  echo "==> Keycloak and RBAC"
  docker pull quay.io/keycloak/keycloak:26.8.4
  "$ROOT/scripts/import-image.sh" quay.io/keycloak/keycloak:26.8.4
  kubectl apply -k "$ROOT/cluster/identity"
  kubectl -n identity rollout status deployment/keycloak --timeout=300s
  docker build -f "$RBAC_DIR/deploy/docker/Dockerfile" -t red-rover/rbac:local "$RBAC_DIR"
  "$ROOT/scripts/import-image.sh" red-rover/rbac:local
  kubectl apply -k "$ROOT/cluster/rbac"
  kubectl -n foundations rollout restart deployment/rbac
  kubectl -n foundations rollout status deployment/rbac --timeout=180s
else
  kubectl -n identity scale deployment/keycloak --replicas=0 >/dev/null 2>&1 || true
  kubectl -n foundations scale deployment/rbac --replicas=0 >/dev/null 2>&1 || true
fi

echo "==> observability"
"$ROOT/scripts/install-observability.sh"

echo "==> LiteLLM"
docker pull ghcr.io/berriai/litellm:main-latest
"$ROOT/scripts/import-image.sh" ghcr.io/berriai/litellm:main-latest
kubectl apply -k "$ROOT/cluster/inference"
kubectl -n foundations rollout restart deployment/litellm
kubectl -n foundations rollout status deployment/litellm --timeout=180s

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

echo "==> project the seed lake"
kubectl -n foundations rollout status deployment/projector --timeout=180s
kubectl -n foundations rollout status deployment/semantic-runtime --timeout=180s
kubectl -n foundations rollout status deployment/semantic-gateway --timeout=180s
kubectl -n foundations exec deploy/projector -- python -c "import urllib.request; urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/project', method='POST'))"
kubectl -n foundations exec deploy/semantic-runtime -- python -c "import json,urllib.request; products=json.load(urllib.request.urlopen('http://document-hub.foundations.svc:4177/v1/status'))['products'];
[urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/recompute', data=json.dumps({'productId': product}).encode(), headers={'content-type':'application/json'}, method='POST')) for product in products]"

if [ "$AUTH" = "true" ]; then
  echo "==> enable auth on hub, gateway, harness, and rbac"
  kubectl -n foundations set env deployment/document-hub REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=document-hub
  kubectl -n foundations set env deployment/semantic-gateway REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=semantic-gateway
  kubectl -n foundations set env deployment/harness REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=agent-harness
  for deploy in registry session orchestrator worker; do
    kubectl -n foundations set env "deployment/${deploy}" REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL" RBAC_URL="$RBAC_URL" TOKEN_AUDIENCE=agent-harness
  done
  kubectl -n foundations set env deployment/rbac REQUIRE_AUTH=true ISSUER_URL="$ISSUER_URL" JWKS_URL="$JWKS_URL"
  kubectl -n foundations rollout status deployment/document-hub --timeout=180s
  kubectl -n foundations rollout status deployment/semantic-gateway --timeout=180s
  kubectl -n foundations rollout status deployment/harness --timeout=180s
  for deploy in registry session orchestrator worker; do
    kubectl -n foundations rollout status "deployment/${deploy}" --timeout=180s
  done
  kubectl -n foundations rollout status deployment/rbac --timeout=180s
else
  kubectl -n foundations set env deployment/document-hub REQUIRE_AUTH=false >/dev/null 2>&1 || true
  kubectl -n foundations set env deployment/semantic-gateway REQUIRE_AUTH=false >/dev/null 2>&1 || true
  kubectl -n foundations set env deployment/harness REQUIRE_AUTH=false >/dev/null 2>&1 || true
  for deploy in registry session orchestrator worker; do
    kubectl -n foundations set env "deployment/${deploy}" REQUIRE_AUTH=false >/dev/null 2>&1 || true
  done
fi

"$ROOT/scripts/check-namespaces.sh"

echo
echo "Local environment is up."
echo "  Admin        http://127.0.0.1:4180"
echo "  Document hub http://127.0.0.1:4177"
echo "  Harness      http://127.0.0.1:8080"
echo "  Gateway      http://127.0.0.1:8081"
echo "  LiteLLM      http://127.0.0.1:4000"
echo "  MinIO        http://127.0.0.1:9001  (local-access / local-secret)"
echo "  ClickHouse   http://127.0.0.1:8123"
echo "  Grafana      http://127.0.0.1:3000  (admin / local-grafana-admin)"
echo "  Prometheus   http://127.0.0.1:9090"
if [ "$AUTH" = "true" ]; then
  echo "  Keycloak     http://127.0.0.1:8088  (admin / local-keycloak-admin)"
  echo "  RBAC         http://127.0.0.1:8084"
  echo "  Auth user    set AUTH_USER and AUTH_PASSWORD after creating the Keycloak user"
fi
echo
echo "Add Bedrock, Anthropic, or OpenAI credentials to .env, then rerun ./scripts/up.sh."
echo "Auth-on profile: AUTH=true ./scripts/up.sh"
