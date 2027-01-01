# Local implementation

Current state of `red-rover-local`, taken from scripts, Compose, cluster manifests, ClickHouse migrations, observability values, and the admin application in this working tree. Prior design documents were not used as the source of truth.

This repository starts the laptop environment used to run hub, graph, harness, ClickHouse, LiteLLM, observability, and the admin workbench. Application images and the seed corpus come from sibling checkouts. `AUTH=true` also starts Keycloak and the RBAC service.

## Pages

| Page | Contents |
| --- | --- |
| [architecture.md](architecture.md) | Host Compose, k3d cluster, sibling images, and what this repository owns |
| [layout.md](layout.md) | Every root in the repository and what each file does |
| [config.md](config.md) | Every setting, default, and whether the run path reads it |
| [bootstrap.md](bootstrap.md) | `up.sh`, `down.sh`, `status.sh`, Makefile, and helper scripts |
| [compose.md](compose.md) | MinIO, seed job, and admin container |
| [cluster.md](cluster.md) | k3d ports, namespaces, Keycloak, RBAC, and the cluster kustomization |
| [clickhouse.md](clickhouse.md) | Local ClickHouse, users, migrations, and grants |
| [lake.md](lake.md) | Buckets, seed sync, and projection cleanup |
| [inference.md](inference.md) | LiteLLM, upstream model selection, and audit callback |
| [hub.md](hub.md) | Local document-hub Deployment and Service |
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
| `scripts/` | Start, stop, status, seed, image import, observability install, LiteLLM secret |
| `docker-compose.yml` | MinIO, one-shot seed, admin console |
| `cluster/` | k3d config, namespaces, ClickHouse, LiteLLM, hub, Keycloak, RBAC, observability values |
| `admin/` | Workbench UI and Node proxy on port 4180 |
| `Makefile` | `up`, `down`, `status`, `seed`, `logs` |

Sibling checkouts expected next to this repository:

- `../red-rover-hub`
- `../red-rover-graph`
- `../red-rover-agent-harness`
- `../red-rover-rbac` when `AUTH=true`

## How it works

```mermaid
flowchart TB
  subgraph host [Host]
    MinIO[MinIO :9000]
    Admin[Admin :4180]
  end
  subgraph k3d [k3d cluster red-rover]
    Hub[document-hub]
    Graph[projector runtime gateway]
    Harness[harness registry session orchestrator worker]
    CH[ClickHouse]
    LLM[LiteLLM]
    OBS[observability]
    KC[Keycloak AUTH=true]
    RBAC[rbac AUTH=true]
  end
  Admin --> Hub
  Admin --> Harness
  Admin --> KC
  Admin --> RBAC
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
```

`./scripts/up.sh` starts MinIO and admin, seeds the lake, creates or starts the k3d cluster, applies namespaces, ClickHouse, and LiteLLM config, migrates ClickHouse, installs observability, then builds and deploys LiteLLM, graph, harness, and the document hub. After graph is ready it posts `/project` and `/recompute`, then runs `scripts/check-namespaces.sh`.

Default `AUTH` is `false`. Hub, gateway, harness control, and the split harness processes stay `REQUIRE_AUTH=false`. `AUTH=true ./scripts/up.sh` starts Keycloak `26.8.4` and RBAC, then sets `REQUIRE_AUTH=true` on hub, gateway, harness control, registry, session, orchestrator, worker, and rbac. Model credentials come from `.env`.

## Checks

There is no CI workflow and no test suite in this repository.

Current working tree:

- `admin` `npm run build` passes
- `sh -n` passes on every script under `scripts/` and `cluster/clickhouse/migrate.sh`
- `kubectl kustomize` passes on `cluster`, `cluster/hub`, `cluster/identity`, `cluster/rbac`, and `cluster/clickhouse`

Runtime checks are `scripts/status.sh` and admin `GET /api/status`. `AUTH=true ./scripts/status.sh` also probes Keycloak certs and RBAC `/readyz`.

## Current limits

- `make seed` runs Compose `minio-seed` only. It does not start MinIO.
- `status.sh` does not probe LiteLLM. Admin `/api/status` does.
- Default `./scripts/up.sh` leaves Keycloak and RBAC unstarted. A later `AUTH=false` run scales those Deployments to 0 when they exist.
- Realm import `users` is empty. ClickHouse `rbac.users` is empty after migrate. Groups and roles are seeded.
- Admin with `AUTH=true` password-grants `AUTH_USER` / `AUTH_PASSWORD`. Until those are set it sends no bearer token.
- Projector and runtime stay `REQUIRE_AUTH=false` on both profiles.
- `check-namespaces.sh` does not require Keycloak or RBAC Deployments.
- `red-rover-local-environment` is created at seed and has no consumer in this repository.
- Local ClickHouse data is lost on every `down.sh` because the cluster is deleted.
- Local harness deploy starts `harness`, `registry`, `session`, `orchestrator`, and `worker`. The `eval` process is not in `red-rover-agent-harness/deploy/local/`.
- ClickHouse default password is hardcoded as `local-default` in `cluster/clickhouse/clickhouse.yaml`. Changing `CLICKHOUSE_DEFAULT_PASSWORD` in `.env` changes the admin container, not the ClickHouse StatefulSet.
- `cluster/kustomization.yaml` applies LiteLLM before `apply-inference-secret.sh` creates Secret `litellm`.
- `up.sh` does not source `.env`. Compose loads `.env` for MinIO and admin. `apply-inference-secret.sh` is the script that sources `.env`. `AUTH` must be in the process environment for `up.sh`.
- Admin React pages do not call `/api/gateway`, `/api/projector`, or `/api/rbac`. Those proxies exist on the server.
- Admin `RUNTIME_URL` is probed by `/api/status` and is not proxied.
- Seed sync of `clients/` and `industries/` does not pass `--delete`.
- There is no `.docs` page in this repository besides this implementation set. The admin Design page reads sibling hub, graph, and harness `.docs`.
