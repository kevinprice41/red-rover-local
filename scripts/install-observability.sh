#!/bin/sh
# Install the GitOps observability stack on the local k3d cluster.
# MinIO stands in for S3. Helm chart versions are pinned here because GitOps
# versions.yaml still records pin-at-release.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
VALUES="$ROOT/cluster/observability/values"

helm repo add prometheus-community https://prometheus-community.github.io/helm-charts >/dev/null
helm repo add grafana-community https://grafana-community.github.io/helm-charts >/dev/null
helm repo add open-telemetry https://open-telemetry.github.io/opentelemetry-helm-charts >/dev/null
helm repo update >/dev/null

kubectl apply -k "$ROOT/cluster/observability"

helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --version 96.9.5 \
  --namespace observability \
  --values "$VALUES/monitoring.yaml" \
  --wait --timeout 10m

helm upgrade --install loki grafana-community/loki \
  --version 22.6.1 \
  --namespace observability \
  --values "$VALUES/loki.yaml" \
  --wait --timeout 10m

helm upgrade --install tempo grafana-community/tempo \
  --version 3.2.2 \
  --namespace observability \
  --values "$VALUES/tempo.yaml" \
  --wait --timeout 8m

helm upgrade --install collector-gateway open-telemetry/opentelemetry-collector \
  --version 0.185.0 \
  --namespace observability \
  --values "$VALUES/collector-gateway.yaml" \
  --wait --timeout 8m

helm upgrade --install collector-agent open-telemetry/opentelemetry-collector \
  --version 0.185.0 \
  --namespace observability-node \
  --values "$VALUES/collector-agent.yaml" \
  --wait --timeout 8m

helm upgrade --install node-exporter prometheus-community/prometheus-node-exporter \
  --version 6.0.1 \
  --namespace observability-node \
  --values "$VALUES/node-exporter.yaml" \
  --wait --timeout 5m

kubectl apply -k "$ROOT/cluster/observability"
