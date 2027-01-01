#!/bin/sh
# Stop host Compose services. The Rancher Desktop Kubernetes cluster stays up.
# Volumes stay unless --volumes is passed.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"

if [ "${1:-}" = "--volumes" ]; then
  docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" down --volumes
else
  docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT" down
fi
