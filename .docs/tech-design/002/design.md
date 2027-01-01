# Local namespace check

## Requirements overview

Enhancement `001` created laptop namespaces `foundations`, `local`, and `local-data`, and moved hub, graph, harness, and LiteLLM into `foundations`. The grill of that implementation accepted this laptop rule:

- `up.sh` runs an expanded namespace check that also expects the `foundations` Deployments

The grill of this enhancement then assumed a fresh start. There is no running laptop cluster to tear down. A fresh k3d cluster never creates `apps`, `agents`, `knowledge`, or `inference`. Bootstrap therefore needs the expanded check, and the sibling local-build scripts must restart and wait in `foundations`.

Local NetworkPolicy stays optional. Tenant traffic tightening lives in the GitOps companion design.

## Current state

[`scripts/check-namespaces.sh`](../../../scripts/check-namespaces.sh) requires `foundations`, `data`, `local`, `local-data`, and `observability`, and forbids `apps`, `agents`, `knowledge`, and `inference`. It does not check Deployments. [`scripts/up.sh`](../../../scripts/up.sh) never calls it.

[`scripts/up.sh`](../../../scripts/up.sh) applies `cluster/namespaces.yaml`, then starts ClickHouse, LiteLLM, graph, harness, and hub. A fresh cluster creates the current namespace set only.

Sibling [`red-rover-graph/scripts/local-build.sh`](../../../../red-rover-graph/scripts/local-build.sh) and [`red-rover-agent-harness/scripts/local-build.sh`](../../../../red-rover-agent-harness/scripts/local-build.sh) apply manifests into `foundations`, then restart and wait in `knowledge` and `agents`. Those namespaces are absent on a fresh cluster.

Expected `foundations` Deployments after a successful `up.sh`:

- `document-hub`
- `projector`
- `semantic-runtime`
- `semantic-gateway`
- `harness`
- `litellm`

Harness local profile also runs `registry`, `session`, `orchestrator`, and `worker`. The `001` design named `harness` as the control Deployment. The expanded check should require the six names from `001`, and it may also require the other harness processes that the local profile already starts.

## Target bootstrap contract

```mermaid
flowchart TB
  Apply[up.sh apply namespaces and workloads]
  Check[check-namespaces.sh]
  Ready[foundations Deployments present]

  Apply --> Check
  Check --> Ready
```

```mermaid
sequenceDiagram
  participant Up as up.sh
  participant Cluster as k3d cluster
  participant Check as check-namespaces.sh

  Up->>Cluster: apply foundations, local, local-data
  Up->>Cluster: start foundations workloads
  Up->>Check: run after hub and graph are Ready
  Check-->>Up: namespaces and Deployments match
```

## New and enhanced

### New

- Deployment checks in `check-namespaces.sh`
- `up.sh` call to that check after the seed-lake projection

### Enhanced

- [`scripts/check-namespaces.sh`](../../../scripts/check-namespaces.sh)
- [`scripts/up.sh`](../../../scripts/up.sh)
- Sibling graph and harness `local-build.sh` restart and wait commands, so they use `foundations`

### Unchanged

- Namespace objects from `001`
- Host ports and NodePorts
- Local NetworkPolicy remains optional
- ClickHouse stays in `data`
- Sibling local manifests already deploy into `foundations`
- `check-namespaces.sh` still forbids `apps`, `agents`, `knowledge`, and `inference`

## Required changes

### Point sibling local-build scripts at `foundations`

[`red-rover-graph/scripts/local-build.sh`](../../../../red-rover-graph/scripts/local-build.sh) restarts and waits in `foundations`.

[`red-rover-agent-harness/scripts/local-build.sh`](../../../../red-rover-agent-harness/scripts/local-build.sh) restarts and waits in `foundations`.

### Expand `scripts/check-namespaces.sh`

Keep the current namespace require and forbid lists. Add:

```sh
require_deploy() {
  if ! kubectl -n foundations get deploy "$1" >/dev/null 2>&1; then
    echo "missing foundations deployment $1" >&2
    exit 1
  fi
}

require_deploy document-hub
require_deploy projector
require_deploy semantic-runtime
require_deploy semantic-gateway
require_deploy harness
require_deploy litellm
```

Also require `registry`, `session`, `orchestrator`, and `worker` if those Deployments are part of the local harness profile at implementation time. They are part of the current local profile.

Keep `set -eu` and explicit namespace flags.

### Call the check from `up.sh`

After the seed-lake projection, and before the success banner:

```sh
"$ROOT/scripts/check-namespaces.sh"
```

Do not add a leftover-namespace deletion step. A fresh cluster never creates those names. The check still fails if one of them is present.

The check needs a live cluster, so it stays out of `sh -n` success as a runtime step. `sh -n` still has to pass on both scripts.

## Data model

No local record schema changes. Bootstrap asserts the current namespace and Deployment names.

## References needed for implementation

| Artifact | Why |
| --- | --- |
| [`001` local design](../001/design.md) | Namespace and Deployment names the check must prove |
| [`scripts/up.sh`](../../../scripts/up.sh) | Bootstrap order |
| [`scripts/check-namespaces.sh`](../../../scripts/check-namespaces.sh) | Current namespace-only check |
| [`cluster/namespaces.yaml`](../../../cluster/namespaces.yaml) | Target namespace list |
| GitOps companion `002` | Same current namespace set on the tenant cluster |
| Sibling local-build scripts | Restart and wait must use `foundations` on a fresh cluster |

## Tests

Recommended checks:

1. After `up.sh`, `scripts/check-namespaces.sh` passes.
2. `kubectl get ns` lists `foundations`, `data`, `local`, `local-data`, and `observability`. It does not list `apps`, `agents`, `knowledge`, or `inference`.
3. `kubectl -n foundations get deploy` shows `document-hub`, `projector`, `semantic-runtime`, `semantic-gateway`, `harness`, and `litellm`.
4. `sh -n` on `scripts/up.sh` and `scripts/check-namespaces.sh`.
5. Host health checks in `scripts/status.sh` still pass on the same ports.

Live laptop checks stay operator steps when no local cluster is running.

## Lint and related checks

- `kubectl kustomize cluster` and `kubectl kustomize cluster/hub` still succeed
- YAML parse of unchanged `001` manifests
- Search the repository source for leftover `apps.svc`, `agents.svc`, `knowledge.svc`, and `inference.svc`
- Search sibling local-build scripts for `kubectl -n knowledge` and `kubectl -n agents`

Keep the current shell style: `set -eu`, explicit namespace flags, and no extra frameworks.
