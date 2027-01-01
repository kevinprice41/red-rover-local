# Local documentation

Current-state documentation for this repository. Pages are taken from scripts, Compose, cluster manifests, ClickHouse migrations, observability values, and the admin application.

| If you need to… | Open |
| --- | --- |
| Understand the current local environment | [Implementation](implementation/README.md) |
| See how the pieces fit | [Architecture](implementation/architecture.md) |
| See every file in the tree | [Layout](implementation/layout.md) |
| Look up a setting | [Config](implementation/config.md) |
| See start, stop, and status | [Bootstrap](implementation/bootstrap.md) |
| See MinIO and admin Compose | [Compose](implementation/compose.md) |
| See the Rancher Desktop cluster and namespaces | [Cluster](implementation/cluster.md) |
| See local ClickHouse | [ClickHouse](implementation/clickhouse.md) |
| See buckets and seed | [Lake](implementation/lake.md) |
| See LiteLLM | [Inference](implementation/inference.md) |
| See the local hub profile | [Hub](implementation/hub.md) |
| See the local foundation profile | [Foundation](implementation/foundation.md) |
| See sibling graph and harness profiles | [Workloads](implementation/workloads.md) |
| See collectors, Grafana, Loki, and Tempo | [Observability](implementation/observability.md) |
| Read the admin HTTP contract | [Admin HTTP](implementation/admin-http.md) |
| See the workbench pages | [Admin UI](implementation/admin-ui.md) |
| Look up record shapes | [Data](implementation/data.md) |
| See bootstrap, chat, and telemetry flows | [Flows](implementation/flows.md) |
| Start or rebuild the environment | [Local](implementation/local.md) |
| Create Keycloak admin credentials after setup | [Keycloak admin setup](setup/keycloak-admin.md) |
| See what the checks cover | [Tests](implementation/tests.md) |

## Layout

```text
.docs/
  implementation/     current state of the repository
  setup/              operator manuals
```
