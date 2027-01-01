# Local

## Prerequisites

Docker, kubectl, k3d, and Helm. Sibling checkouts `red-rover-hub`, `red-rover-graph`, and `red-rover-agent-harness` next to this repository. `AUTH=true` also needs `red-rover-rbac`.

Copy `.env.example` to `.env` before expecting model steps to succeed. `up.sh` itself does not source `.env`. Compose loads `.env` for MinIO and admin. `apply-inference-secret.sh` sources `.env` for LiteLLM. Pass `AUTH=true` in the process environment; `up.sh` does not read `AUTH` from `.env`.

## Start

```sh
./scripts/up.sh
```

or `make up`.

Auth-on profile:

```sh
AUTH=true ./scripts/up.sh
```

The finish banner prints admin, hub, harness, gateway, LiteLLM, MinIO console, ClickHouse, Grafana, and Prometheus. `AUTH=true` also prints Keycloak, RBAC, and a reminder to set `AUTH_USER` and `AUTH_PASSWORD` after creating the Keycloak user. Realm import has no users.

## Addresses

| Piece | Address |
| --- | --- |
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
| Kubernetes API | host port 6550 |

Keycloak and RBAC answer on those host ports after `AUTH=true`.

## Rebuild

```sh
../red-rover-graph/scripts/local-build.sh
../red-rover-agent-harness/scripts/local-build.sh
docker compose up -d --build admin
```

Hub rebuild is the image build, import, apply, and restart sequence in `up.sh`. There is no separate hub local-build script in this repository. RBAC rebuild is the image build, import, apply, and restart sequence in `AUTH=true ./scripts/up.sh`.

## Seed and logs

```sh
make seed
make logs
```

`make seed` requires MinIO already running.

## Status

```sh
./scripts/status.sh
AUTH=true ./scripts/status.sh
```

`AUTH=true` probes Keycloak certs and RBAC `/readyz`. Admin status is `GET http://127.0.0.1:4180/api/status`.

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

Default `./scripts/up.sh` keeps auth off on the local hub, gateway, and harness. `AUTH=true` turns auth on and starts Keycloak and RBAC. Admin then password-grants `AUTH_USER` and `AUTH_PASSWORD`. Until those are set it sends no bearer token.

## Checks

See [tests.md](tests.md).
