#!/bin/sh
# Fail with a clear install hint when a local tool is missing.
set -eu

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "missing $1. $2" >&2
    exit 1
  fi
}

need docker "Install Docker Desktop, then start it."
need kubectl "Install kubectl, for example: brew install kubectl"
need k3d "Install k3d, for example: brew install k3d"
need helm "Install Helm, for example: brew install helm"
need git "Install Git, for example: brew install git"
need curl "Install curl."

if ! docker info >/dev/null 2>&1; then
  echo "Docker is installed but the daemon is not running." >&2
  exit 1
fi
