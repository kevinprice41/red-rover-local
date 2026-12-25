#!/bin/sh
# Stop the local cluster and host services. Volumes stay unless --volumes is passed.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
CLUSTER_NAME="${CLUSTER_NAME:-red-rover}"

if command -v k3d >/dev/null 2>&1; then
  k3d cluster delete "$CLUSTER_NAME" >/dev/null 2>&1 || true
fi

if [ "${1:-}" = "--volumes" ]; then
  docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" down --volumes
else
  docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" down
fi
