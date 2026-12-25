#!/bin/sh
# Import a local Docker image into the k3d node for the current platform.
# k3d 5.9.0 runs ctr --all-platforms, which fails on Docker's containerd
# store when the saved index lists platforms that were never pulled.
set -eu

if [ "$#" -ne 1 ]; then
  echo "usage: $0 IMAGE" >&2
  exit 1
fi

IMAGE="$1"
CLUSTER_NAME="${CLUSTER_NAME:-red-rover}"
NODE="k3d-${CLUSTER_NAME}-server-0"

docker save "$IMAGE" | docker exec -i "$NODE" ctr --namespace k8s.io images import -
