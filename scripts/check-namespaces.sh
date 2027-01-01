#!/bin/sh
# Confirm the laptop cluster matches the foundations namespace contract.
set -eu

namespaces="$(kubectl get ns -o jsonpath='{range .items[*]}{.metadata.name}{"\n"}{end}')"

require_ns() {
  if ! printf '%s\n' "$namespaces" | grep -qx "$1"; then
    echo "missing namespace $1" >&2
    exit 1
  fi
}

forbid_ns() {
  if printf '%s\n' "$namespaces" | grep -qx "$1"; then
    echo "unexpected namespace $1 is still present" >&2
    exit 1
  fi
}

require_deploy() {
  if ! kubectl -n foundations get deploy "$1" >/dev/null 2>&1; then
    echo "missing foundations deployment $1" >&2
    exit 1
  fi
}

require_ns foundations
require_ns data
require_ns identity
require_ns acme
require_ns acme-data
require_ns observability

forbid_ns apps
forbid_ns agents
forbid_ns knowledge
forbid_ns inference

require_deploy document-hub
require_deploy projector
require_deploy semantic-runtime
require_deploy semantic-gateway
require_deploy harness
require_deploy registry
require_deploy session
require_deploy orchestrator
require_deploy worker
require_deploy rbac
require_deploy foundation
require_deploy litellm

echo "namespace contract ok"
