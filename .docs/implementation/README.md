# Local implementation

Current state of `red-rover-local`, taken from scripts, Compose, cluster manifests, ClickHouse migrations, chart overlays, observability values, and the admin application in this working tree.

This repository deploys the laptop application stack used for local development and verification. It starts MinIO and the admin workbench, then deploys onto the Rancher Desktop Kubernetes cluster: ClickHouse, Keycloak, RBAC, LiteLLM, observability, document-hub, graph, harness, and the foundation admin UI. Chart names and versions come from the sibling GitOps catalog. GitOps does not mention this repository. Application images are built from sibling checkouts and tagged `:local`.

Client identity on this cluster is `acme`. Environment identity is `acme-primary`. Cluster profiles set `REQUIRE_AUTH=true`. Source-run defaults in the application repositories stay auth-off.

## Pages

| Page | Contents |
| --- | --- |
| [architecture.md](architecture.md) | Host Compose, Rancher Desktop Kubernetes, sibling images, GitOps chart catalog, and what this repository owns |
| [layout.md](layout.md) | Every root in the repository and what each file does |
| [config.md](config.md) | Every setting, default, and whether the run path reads it |
| [bootstrap.md](bootstrap.md) | `up.sh`, `down.sh`, `status.sh`, Makefile, and helper scripts |
| [compose.md](compose.md) | MinIO, seed job, and admin container |
| [cluster.md](cluster.md) | Rancher Desktop cluster, host ports, namespaces, Keycloak, RBAC, foundation, and the cluster kustomization |
| [clickhouse.md](clickhouse.md) | Local ClickHouse, users, migrations, and grants |
| [lake.md](lake.md) | Buckets, seed sync, and projection cleanup |
| [inference.md](inference.md) | LiteLLM Helm install, upstream model selection, and leftover raw manifests |
| [hub.md](hub.md) | Local document-hub Deployment and Service |
| [foundation.md](foundation.md) | Local foundation admin Deployment and host Service |
| [workloads.md](workloads.md) | Sibling graph and harness local profiles applied by `up.sh` |
| [observability.md](observability.md) | Helm stack, collectors, Grafana, Loki, and Tempo |
| [admin-http.md](admin-http.md) | Admin server routes, proxies, ClickHouse queries, and ontology parse |
| [admin-ui.md](admin-ui.md) | Workbench pages, store, chat, registry, knowledge, and evaluations |
| [data.md](data.md) | Status, ontology, run, and evaluation record shapes used by the workbench |
| [flows.md](flows.md) | Bootstrap, teardown, seed, chat, attach, and telemetry flows |
| [local.md](local.md) | How to start, rebuild, stop, and inspect the environment |
| [tests.md](tests.md) | What this repository checks and the current check results |

## Logical breakdown

| Path | What it is |
| --- | --- |
| `scripts/` | Start, stop, status, seed, GitOps chart install, LiteLLM secret |
| `docker-compose.yml` | MinIO, one-shot seed, admin console |
| `cluster/` | Namespaces, ClickHouse, identity database, hub, foundation, RBAC, chart overlays, observability values |
| `admin/` | Workbench UI and Node proxy on port 4180 |
| `Makefile` | `up`, `down`, `status`, `seed`, `logs` |

Sibling checkouts expected next to this repository:

- `../red-rover-hub`
- `../red-rover-graph`
- `../red-rover-agent-harness`
- `../red-rover-rbac`
- `../red-rover-foundation`
- `../red-rover-gitops`

## How it works

```mermaid
flowchart TB
  subgraph host [Host]
    MinIO[MinIO :9000]
    Admin[Admin :4180]
  end
  subgraph cluster [Rancher Desktop Kubernetes]
    Found[foundation :8085]
    Hub[document-hub]
    Graph[projector runtime gateway]
    Harness[harness registry session orchestrator worker]
    CH[ClickHouse]
    LLM[LiteLLM]
    OBS[observability]
    KC[Keycloak]
    RBAC[rbac]
  end
  GitOps[sibling red-rover-gitops charts]
  Admin --> Hub
  Admin --> Harness
  Admin --> KC
  Admin --> RBAC
  Found --> KC
  Found --> RBAC
  Hub --> MinIO
  Graph --> MinIO
  Graph --> CH
  Harness --> Hub
  Harness --> Graph
  Harness --> LLM
  Harness --> CH
  RBAC --> CH
  Hub --> RBAC
  Graph --> RBAC
  Harness --> RBAC
  Hub --> KC
  Graph --> KC
  Harness --> KC
  RBAC --> KC
  OBS --> CH
  OBS --> MinIO
  GitOps --> KC
  GitOps --> LLM
  GitOps --> OBS
```

`./scripts/up.sh` starts MinIO and admin, seeds the lake, uses the running Rancher Desktop Kubernetes cluster, applies namespaces and ClickHouse, migrates ClickHouse, installs the laptop subset of GitOps charts, then builds and deploys RBAC, graph, harness, document-hub, and foundation. After graph is ready it posts `/project` and `/recompute` while hub, gateway, and harness still have `REQUIRE_AUTH=false` in their manifests. It then waits for foundation `/readyz` on host port 8085 and sets `REQUIRE_AUTH=true` on hub, gateway, and harness.

The workbench Compose default `AUTH` is `false`. Cluster processes still require tokens after `up.sh` finishes. Set workbench `AUTH=true` plus `AUTH_USER` and `AUTH_PASSWORD` after creating a Keycloak user if the workbench should attach a bearer token.

## Checks

There is no CI workflow and no test suite in this repository.

Current working tree:

- `kubectl kustomize` passes on `cluster`, `cluster/hub`, `cluster/identity`, `cluster/foundation`, `cluster/rbac`, and `cluster/clickhouse`
- `sh -n` passes on `scripts/up.sh`, `scripts/status.sh`, `scripts/install-charts.sh`, and `scripts/install-observability.sh`

Live `./scripts/up.sh`, Keycloak hand setup, and foundation sign-in were not run in this documentation pass.

## Current limits

- `make seed` runs Compose `minio-seed` only. It does not start MinIO.
- `status.sh` does not probe LiteLLM. Admin `/api/status` does.
- Realm import `users` is empty. ClickHouse `rbac.users` is empty after migrate. Groups and roles are seeded. The first Red Rover admin is created by hand.
- Projector and runtime stay `REQUIRE_AUTH=false`.
- `check-namespaces.sh` requires foundation and RBAC Deployments. It does not require the Keycloak StatefulSet.
- `red-rover-local-environment` is created at seed and has no consumer in this repository.
- `down.sh` stops Compose and leaves the Rancher Desktop Kubernetes cluster running, so ClickHouse PVC data survives a stop.
- Local harness deploy starts `harness`, `registry`, `session`, `orchestrator`, and `worker`. The `eval` process is not in `red-rover-agent-harness/deploy/local/`.
- Harness live reload is on only when `ENVIRONMENT_ID=local`. This laptop profile sets `acme-primary`, so that live-reload path does not run.
- ClickHouse default password is hardcoded as `local-default` in `cluster/clickhouse/clickhouse.yaml`. Changing `CLICKHOUSE_DEFAULT_PASSWORD` in `.env` changes the admin container, not the ClickHouse StatefulSet.
- `up.sh` does not source `.env`. Compose loads `.env` for MinIO and admin. `apply-inference-secret.sh` is the script that sources `.env`.
- Admin React pages do not call `/api/gateway`, `/api/projector`, or `/api/rbac`. Those proxies exist on the server.
- Admin `RUNTIME_URL` is probed by `/api/status` and is not proxied.
- Seed sync of `clients/` and `industries/` does not pass `--delete`.
- `cluster/inference/` remains in the tree. Current `up.sh` installs LiteLLM from the GitOps Helm chart and does not apply that kustomization. The Helm overlay does not mount `audit_callback.py`.
- Local ClickHouse stays a raw StatefulSet. The ClickHouse operator chart is not installed. NATS is not installed. AWS-only charts stay off this cluster.
- `install-observability.sh` now execs `install-charts.sh`, so calling it alone also installs CloudNativePG, Keycloak, and LiteLLM.
