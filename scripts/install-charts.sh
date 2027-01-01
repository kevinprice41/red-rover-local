#!/bin/sh
# Install the laptop subset of GitOps charts. Chart names and versions come from
# the sibling GitOps catalog. AWS-only charts stay off this cluster.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
RED_ROVER_ROOT="${RED_ROVER_ROOT:-$(CDPATH= cd -- "$ROOT/.." && pwd)}"
GITOPS_DIR="${GITOPS_DIR:-$RED_ROVER_ROOT/red-rover-gitops}"
VALUES="$ROOT/cluster/charts/values"
OBS_VALUES="$ROOT/cluster/observability/values"

if [ ! -f "$GITOPS_DIR/versions.yaml" ]; then
  echo "missing GitOps catalog at $GITOPS_DIR/versions.yaml" >&2
  exit 1
fi

chart_path() {
  echo "$GITOPS_DIR/charts/$1"
}

require_chart() {
  name="$1"
  catalog="$2"
  path="$(chart_path "$name")"
  if [ ! -f "$path/Chart.yaml" ]; then
    echo "missing vendored chart $path" >&2
    exit 1
  fi
  actual="$(awk '/^version:/ {print $2; exit}' "$path/Chart.yaml")"
  if [ "$actual" != "$catalog" ]; then
    echo "chart $name version $actual does not match GitOps catalog $catalog" >&2
    exit 1
  fi
}

install_chart() {
  release="$1"
  chart="$2"
  namespace="$3"
  values_file="$4"
  catalog_name="$chart"
  case "$chart" in
    collector-gateway|collector-agent) catalog_name="collector" ;;
  esac
  catalog="$(python3 "$ROOT/scripts/chart-version.py" "$GITOPS_DIR/versions.yaml" "$catalog_name")"
  require_chart "$chart" "$catalog"
  echo "helm $release from GitOps chart $chart $catalog"
  if [ -n "$values_file" ]; then
    helm upgrade --install "$release" "$(chart_path "$chart")" \
      --namespace "$namespace" \
      --create-namespace \
      --values "$values_file" \
      --wait --timeout 10m
  else
    helm upgrade --install "$release" "$(chart_path "$chart")" \
      --namespace "$namespace" \
      --create-namespace \
      --wait --timeout 10m
  fi
}

echo "==> GitOps charts for local"
install_chart cloudnative-pg cloudnative-pg cnpg-system "$VALUES/cloudnative-pg.yaml"
if kubectl -n kube-system get deployment metrics-server >/dev/null 2>&1; then
  echo "metrics-server already present"
else
  install_chart metrics-server metrics-server kube-system "$VALUES/metrics-server.yaml"
fi
install_chart keda keda keda "$VALUES/keda.yaml"

kubectl apply -k "$ROOT/cluster/identity"
echo "==> wait for Keycloak database"
i=0
until kubectl -n identity get cluster keycloak-db >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "Keycloak database Cluster did not appear" >&2
    exit 1
  fi
  sleep 2
done
kubectl -n identity wait --for=condition=Ready cluster/keycloak-db --timeout=300s

install_chart keycloak keycloak identity "$VALUES/keycloak.yaml"
kubectl apply -f "$GITOPS_DIR/platform/identity/keycloak-service.yaml"
kubectl -n identity rollout status statefulset/keycloak --timeout=300s

"$ROOT/scripts/apply-inference-secret.sh"
install_chart litellm litellm foundations "$VALUES/litellm.yaml"

kubectl apply -k "$ROOT/cluster/observability"
install_chart monitoring monitoring observability "$OBS_VALUES/monitoring.yaml"
install_chart loki loki observability "$OBS_VALUES/loki.yaml"
install_chart tempo tempo observability "$OBS_VALUES/tempo.yaml"
install_chart collector-gateway collector-gateway observability "$OBS_VALUES/collector-gateway.yaml"
install_chart collector-agent collector-agent observability-node "$OBS_VALUES/collector-agent.yaml"
install_chart node-exporter node-exporter observability-node "$OBS_VALUES/node-exporter.yaml"
kubectl apply -k "$ROOT/cluster/observability"
