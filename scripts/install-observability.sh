#!/bin/sh
# Install the GitOps observability charts on the local Rancher Desktop cluster.
# Chart versions come from the sibling GitOps catalog. MinIO stands in for S3.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
exec "$ROOT/scripts/install-charts.sh"
