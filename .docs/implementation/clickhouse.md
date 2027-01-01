# ClickHouse

Local stand-in for the tenant ClickHouse installation. Service DNS is `clickhouse-data.data.svc.cluster.local`. Image `clickhouse/clickhouse-server:24.12`. One replica. PVC 10Gi. ClusterIP HTTP 8123 and native 9000. Host LoadBalancer `clickhouse-host` publishes HTTP 8123.

Default user password in the StatefulSet is `local-default`. Access management is enabled. HTTP `/ping` readiness and liveness probes use `timeoutSeconds: 5` and `failureThreshold: 6` so a busy local ClickHouse is not restarted for a 1s probe timeout.

## users.xml

Only `schema_migrator` is declared in `users.xml`, password `local-schema-migrator`, with access management. Application users are created by the migrate Job so GRANT can update them.

## Secrets

Secret `clickhouse-users` is copied into `data`, `foundations`, and `observability` with the keys each namespace needs. Passwords are `local-<user>` with hyphens, for example `local-loom-writer`. Foundations includes `rbac_writer` and `rbac_reader`.

## Migrate Job

Job `clickhouse-migrate` uses image `clickhouse/clickhouse-server:24.12`, user `schema_migrator`, host `clickhouse-data.data.svc.cluster.local`. `up.sh` deletes the Job before reapplying it.

`migrate.sh`:

1. Wait for ClickHouse.
2. Ensure SQL users from Secret env, including `rbac_writer` and `rbac_reader`.
3. Create `default.schema_migrations`.
4. Apply each `*.sql` file once, in filename order.
5. Record the filename as the version.

## Migrations

| File | Contents |
| --- | --- |
| `000_users.sql` | Create application users and set readonly on readers |
| `001_databases.sql` | `telemetry`, `audit`, `product`, `loom`, `loom_telemetry`, `knowledge` |
| `002_loom.sql` | `loom.records`, `edges`, `chunks`, `code_index` |
| `003_knowledge.sql` | `knowledge.assertions`, `observations`, `findings`, `validations` |
| `004_grants.sql` | Grafana, exporter, writers, readers, backup |
| `005_agents.sql` | Database `agents` and session, run, turn, plan, checkpoint, fact, registry tables |
| `006_agents_grants.sql` | `agents_writer` and `agents_reader` |
| `007_evals.sql` | Database `evals` and definition, case, fixture, execution, case result tables |
| `008_evals_grants.sql` | `evals_writer` and `evals_reader` |
| `009_otel_writer_select.sql` | SELECT on `audit` and `telemetry` for the collector writers |
| `010_run_events.sql` | `agents.run_events` |
| `011_rbac.sql` | Database `rbac` and users, groups, roles, grant, deny, membership tables |
| `012_rbac_seed.sql` | Review groups, roles, and group grants |
| `013_rbac_grants.sql` | `rbac_writer` and `rbac_reader` |

Collector `create_schema` owns the OpenTelemetry tables. Product tables stay with `product_writer`.

## RBAC schema

`011_rbac.sql` creates `rbac.users`, `rbac.groups`, `rbac.roles`, `rbac.group_grants`, `rbac.group_denies`, `rbac.user_groups`, `rbac.user_roles`, `rbac.user_grants`, and `rbac.user_denies`.

`012_rbac_seed.sql` inserts roles `ROL-reader`, `ROL-author`, `ROL-runner`, and `ROL-operator`. It inserts groups `GRP-product-a-discovery`, `GRP-product-a-architecture`, `GRP-foundation-operator`, and `GRP-product-a-runner`, then group grants. It inserts no rows into `rbac.users`.

## Users

| User | Profile | Local password |
| --- | --- | --- |
| default | default | `local-default` |
| schema_migrator | default, access management | `local-schema-migrator` |
| product_writer | default | `local-product-writer` |
| telemetry_writer | default | `local-telemetry-writer` |
| audit_writer | default | `local-audit-writer` |
| exporter | readonly | `local-exporter` |
| grafana | readonly | `local-grafana` |
| loom_writer | default | `local-loom-writer` |
| knowledge_writer | default | `local-knowledge-writer` |
| knowledge_reader | readonly | `local-knowledge-reader` |
| agents_writer | default | `local-agents-writer` |
| agents_reader | readonly | `local-agents-reader` |
| evals_writer | default | `local-evals-writer` |
| evals_reader | readonly | `local-evals-reader` |
| rbac_writer | default | `local-rbac-writer` |
| rbac_reader | readonly | `local-rbac-reader` |
| backup | default | `local-backup` |

These values are for the laptop only.

`down.sh` deletes the cluster, so ClickHouse PVC data does not survive a stop.
