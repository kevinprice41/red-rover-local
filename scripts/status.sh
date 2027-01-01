#!/bin/sh
set -eu

CLUSTER_NAME="${CLUSTER_NAME:-red-rover}"
AUTH="${AUTH:-false}"
failed=0

echo "==> compose"
docker compose ps || true

echo
echo "==> cluster"
if kubectl config current-context >/dev/null 2>&1; then
  kubectl get ns
  echo
  kubectl get pods -A
else
  echo "no kube context"
fi

echo
echo "==> endpoints"
for url in \
  http://127.0.0.1:4180/healthz \
  http://127.0.0.1:4177/healthz \
  http://127.0.0.1:8080/healthz \
  http://127.0.0.1:8081/healthz \
  http://127.0.0.1:8082/healthz \
  http://127.0.0.1:8083/healthz \
  http://127.0.0.1:8123/ping \
  http://127.0.0.1:9000/minio/health/live \
  http://127.0.0.1:3000/api/health \
  http://127.0.0.1:9090/-/ready
do
  if curl -fsS "$url" >/dev/null 2>&1; then
    echo "ok   $url"
  else
    echo "down $url"
  fi
done

if [ "$AUTH" = "true" ]; then
  echo
  echo "==> auth profile"
  certs="http://127.0.0.1:8088/realms/red-rover/protocol/openid-connect/certs"
  rbac="http://127.0.0.1:8084/readyz"
  if curl -fsS "$certs" >/dev/null 2>&1; then
    echo "ok   $certs"
  else
    echo "down $certs"
    failed=1
  fi
  if curl -fsS "$rbac" >/dev/null 2>&1; then
    echo "ok   $rbac"
  else
    echo "down $rbac"
    failed=1
  fi
  if [ "$failed" -ne 0 ]; then
    echo "auth profile is not ready" >&2
    exit 1
  fi
fi
