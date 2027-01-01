# Admin HTTP

`admin/server.mjs` listens on `PORT` or 4180, bind `0.0.0.0`. The container serves the Vite `dist` tree. Unknown static paths fall back to `index.html`.

Vite dev server is port 4181 and proxies `/api` to 4180.

## Auth grant

`AUTH` is enabled only when the env value lowercases to `true`. `reviewToken` returns an empty string when auth is off, or when `AUTH_USER` or `AUTH_PASSWORD` is empty. Otherwise it password-grants Keycloak client `document-hub` at `/realms/red-rover/protocol/openid-connect/token` and caches the access token until 15 seconds before expiry.

Hub, gateway, harness, projector, and RBAC proxies attach `Authorization: Bearer` when that token is present. Ontology fetch uses the same headers. Until `AUTH_USER` and `AUTH_PASSWORD` are set, the server sends no bearer token.

## Routes

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/healthz` | `{ status: "ok", process: "admin" }` |
| GET | `/api/auth` | `{ enabled, user }` |
| GET | `/api/status` | Service probes, ClickHouse databases and counts, store names, host links, auth payload |
| * | `/api/hub/*` | Proxy to `HUB_URL` |
| * | `/api/gateway/*` | Proxy to `GATEWAY_URL` |
| * | `/api/harness/*` | Proxy to `HARNESS_URL` |
| * | `/api/projector/*` | Proxy to `PROJECTOR_URL` |
| * | `/api/rbac/*` | Proxy to `RBAC_URL` |
| GET | `/api/observability` | Grafana, Prometheus, ClickHouse table counts |
| GET | `/api/observability/audit` | Audit rows |
| GET | `/api/observability/telemetry` | Sampled logs and traces |
| GET | `/api/ontology` | Hub ontology parsed into the workbench model |
| GET | `/api/design` | Markdown catalog from mounted sibling `.docs` |
| GET | `/api/design/<group>/<path>` | One design file |
| GET | other | Static file or SPA fallback |

There is no `/api/runtime` proxy. `RUNTIME_URL` is used only by `/api/status`.

Proxy failures return 502 `{ error }`. Design path `..` or a path outside the group root returns 400. Missing design files return 404.

## Status payload

`environmentId` is `local`. `auth.enabled` follows `AUTH`. `auth.user` is `AUTH_USER` when auth is enabled, otherwise empty.

Services probed:

| Key | URL |
| --- | --- |
| hub | `/healthz` |
| gateway | `/healthz` |
| projector | `/healthz` |
| runtime | `/healthz` |
| harness | `/healthz` |
| litellm | `/health/liveliness` |
| minio | `/minio/health/live` |
| grafana | `/api/health` |
| prometheus | `/-/ready` |
| clickhouse | `SELECT 1` |
| keycloak | certs URL when `AUTH=true`, otherwise `{ ok: false }` |
| rbac | `/readyz` when `AUTH=true`, otherwise `{ ok: false }` |

Counts: `loom.records`, `loom.edges`, `knowledge.findings`, `agents.runs`, `audit.otel_logs`, `telemetry.otel_logs`, `telemetry.otel_traces`. Missing tables become `null`.

Links point at host ports 4177, 8080, 9001, 8123, 3000, and 9090.

## ClickHouse

HTTP queries use `CLICKHOUSE_USER` / `CLICKHOUSE_PASSWORD`, default `default` / `local-default`. Filters for audit query params must match `^[A-Za-z0-9._:@+-]+$`.

Audit query keeps rows where `LogAttributes['red-rover.record'] = 'audit'`, newest first, limit 200.

## Ontology parse

`GET /api/ontology` fetches hub `/v1/ontology`. Required files: `manifest.yaml`, `types.yaml`, `relations.yaml`, `vocabulary.ttl`, `shapes.ttl`, `policy.ttl`.

YAML is parsed by a local subset parser. Turtle classes, subclasses, object/datatype/annotation properties, SHACL shapes, and ODRL policies are extracted with regular expressions.

Classes come from `types.yaml`, then vocabulary subclasses that are not already listed inherit collection, view, envelope, headings, and tables from the parent. Predicates come from `relations.yaml`. Derived relations are name plus meaning. Shapes and policies come from Turtle.

View classification:

- World: Client, Industry, Policy, Actor, Organization, Group, User, Role, Permission
- Runtime: CodeSymbol, TestEvidence, Change, Release, ProductionSignal, BuildTask
- Platform classes become `design` when corpus is product, otherwise `platform`
- Product is `design`

## Design docs

Roots default to `/docs/hub`, `/docs/graph`, `/docs/harness`. Compose mounts sibling `.docs` there. The catalog lists every `.md` file recursively. The Design page hides paths that start with `visuals/`. Default document is `README.md`.

## UI usage

React pages call `/api/status`, `/api/hub`, `/api/harness`, `/api/ontology`, `/api/observability`, and `/api/design`. They do not call `/api/gateway`, `/api/projector`, `/api/rbac`, or `/api/auth`. The store reads `auth` from `/api/status`.
