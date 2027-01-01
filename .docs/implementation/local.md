# Local

## Prerequisites

Rancher Desktop with Kubernetes enabled, Docker, kubectl, Helm, git, and curl. Sibling checkouts `red-rover-hub`, `red-rover-graph`, `red-rover-agent-harness`, `red-rover-rbac`, `red-rover-foundation`, and `red-rover-gitops` next to this repository.

Copy `.env.example` to `.env` before expecting model steps to succeed. `up.sh` itself does not source `.env`. Compose loads `.env` for MinIO and admin. `apply-inference-secret.sh` sources `.env` for LiteLLM.

## Start

```sh
./scripts/up.sh
```

or `make up`.

The finish banner prints foundation, admin, hub, harness, gateway, Keycloak, RBAC, LiteLLM, MinIO console, Grafana, and Prometheus. It also prints the Keycloak hand-setup path. Realm import has no users.

Create the Keycloak admin credentials and the first Red Rover admin from [`.docs/setup/keycloak-admin.md`](../setup/keycloak-admin.md).

## Addresses

| Piece | Address |
| --- | --- |
| Foundation | http://127.0.0.1:8085 |
| Admin | http://127.0.0.1:4180 |
| Document hub | http://127.0.0.1:4177 |
| Harness | http://127.0.0.1:8080 |
| Gateway | http://127.0.0.1:8081 |
| Projector | http://127.0.0.1:8082 |
| Runtime | http://127.0.0.1:8083 |
| LiteLLM | http://127.0.0.1:4000 |
| ClickHouse | http://127.0.0.1:8123 |
| MinIO API | http://127.0.0.1:9000 |
| MinIO console | http://127.0.0.1:9001 |
| Grafana | http://127.0.0.1:3000 |
| Prometheus | http://127.0.0.1:9090 |
| Keycloak | http://127.0.0.1:8088 |
| RBAC | http://127.0.0.1:8084 |
| Kubernetes API | Rancher Desktop context `rancher-desktop` |

## Rebuild

```sh
../red-rover-graph/scripts/local-build.sh
../red-rover-agent-harness/scripts/local-build.sh
docker compose up -d --build admin
```

Hub, RBAC, and foundation rebuilds are the image build, apply, and restart sequences in `up.sh`. There is no separate local-build script for those three in this repository.

## Seed and logs

```sh
make seed
make logs
```

`make seed` requires MinIO already running.

## Status

```sh
./scripts/status.sh
```

`status.sh` probes foundation `/readyz`, Keycloak certs, and RBAC `/readyz`. Admin status is `GET http://127.0.0.1:4180/api/status`.

## Stop

```sh
./scripts/down.sh
./scripts/down.sh --volumes
```

## Admin UI without the container

From `admin/`:

```sh
npm ci
npm run build
node server.mjs
```

Dev:

```sh
npm run dev
```

Vite listens on 4181 and proxies `/api` to 4180. The Node server must already be running for that proxy.

## Credentials

Laptop-only values committed in manifests and `.env.example`:

| Store | User | Password |
| --- | --- | --- |
| MinIO | `local-access` | `local-secret` |
| ClickHouse default | `default` | `local-default` |
| ClickHouse `schema_migrator` | `schema_migrator` | `local-schema-migrator` |
| ClickHouse `loom_writer` | `loom_writer` | `local-loom-writer` |
| ClickHouse `knowledge_writer` | `knowledge_writer` | `local-knowledge-writer` |
| ClickHouse `knowledge_reader` | `knowledge_reader` | `local-knowledge-reader` |
| ClickHouse `agents_writer` | `agents_writer` | `local-agents-writer` |
| ClickHouse `rbac_writer` | `rbac_writer` | `local-rbac-writer` |
| ClickHouse `grafana` | `grafana` | `local-grafana` |
| Grafana | `admin` | `local-grafana-admin` |
| LiteLLM master key | | `local-litellm` |
| Keycloak admin | `admin` | `local-keycloak-admin` |
| Keycloak database | `keycloak` | `local-keycloak-db` |

Cluster hub, gateway, and harness require auth after `up.sh` finishes. The workbench Compose default `AUTH` is `false`. Set `AUTH=true` plus `AUTH_USER` and `AUTH_PASSWORD` when the workbench should attach a token.

## Checks

See [tests.md](tests.md).
