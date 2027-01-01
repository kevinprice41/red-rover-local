# Layout

```text
red-rover-local/
  README.md
  Makefile
  .gitignore
  .env.example
  docker-compose.yml
  scripts/
  cluster/
  admin/
  .docs/
```

`.env` is gitignored. `.data/` is gitignored. `admin/node_modules/` and `admin/dist/` are gitignored. `.env.inference` is gitignored and is not read by the current scripts.

## Root files

| Path | Role |
| --- | --- |
| `README.md` | Entry point |
| `Makefile` | `up`, `down`, `status`, `seed`, `logs` |
| `.env.example` | Local MinIO, ClickHouse, cluster name, LiteLLM key, optional provider credentials |
| `docker-compose.yml` | MinIO, seed, admin |
| `.gitignore` | `.data/`, `.env`, `.env.inference`, admin artifacts, logs |

## Scripts

| Path | Role |
| --- | --- |
| `scripts/up.sh` | Full bootstrap. Reads sibling GitOps catalog. Builds `:local` images. Enables cluster auth after lake projection |
| `scripts/check-namespaces.sh` | Require current namespaces and foundations Deployments including foundation and rbac |
| `scripts/down.sh` | Stop Compose. The Rancher Desktop cluster stays up |
| `scripts/status.sh` | Compose, pods, selected health URLs including foundation, Keycloak certs, and RBAC `/readyz` |
| `scripts/require.sh` | Require docker, kubectl, helm, git, curl, and a running Docker daemon |
| `scripts/seed-lake.sh` | Create buckets and sync hub corpus |
| `scripts/install-charts.sh` | Helm install of the laptop GitOps chart subset |
| `scripts/install-observability.sh` | Execs `install-charts.sh` |
| `scripts/chart-version.py` | Print a chart version from sibling GitOps `versions.yaml` |
| `scripts/apply-inference-secret.sh` | Create LiteLLM secrets from `.env` |

## Cluster

| Path | Role |
| --- | --- |
| `cluster/kustomization.yaml` | Namespaces, knowledge and harness ConfigMaps, ClickHouse |
| `cluster/namespaces.yaml` | Seven namespaces including `acme` and `acme-data` |
| `cluster/config/knowledge-storage.yaml` | Local knowledge ConfigMap |
| `cluster/config/harness.yaml` | Local harness ConfigMap |
| `cluster/clickhouse/kustomization.yaml` | ClickHouse objects and generated ConfigMaps |
| `cluster/clickhouse/clickhouse.yaml` | ServiceAccount, secrets, PVC, StatefulSet, Service |
| `cluster/clickhouse/users.xml` | `schema_migrator` only |
| `cluster/clickhouse/migrate.yaml` | Job `clickhouse-migrate` |
| `cluster/clickhouse/migrate.sh` | Wait, ensure users, apply numbered SQL |
| `cluster/clickhouse/migrations/000_users.sql` | Application users |
| `cluster/clickhouse/migrations/001_databases.sql` | Core databases |
| `cluster/clickhouse/migrations/002_loom.sql` | Loom tables |
| `cluster/clickhouse/migrations/003_knowledge.sql` | Knowledge tables |
| `cluster/clickhouse/migrations/004_grants.sql` | Core grants |
| `cluster/clickhouse/migrations/005_agents.sql` | Agents database and tables |
| `cluster/clickhouse/migrations/006_agents_grants.sql` | Agents grants |
| `cluster/clickhouse/migrations/007_evals.sql` | Evals database and tables |
| `cluster/clickhouse/migrations/008_evals_grants.sql` | Evals grants |
| `cluster/clickhouse/migrations/009_otel_writer_select.sql` | Collector SELECT grants |
| `cluster/clickhouse/migrations/010_run_events.sql` | `agents.run_events` |
| `cluster/clickhouse/migrations/011_rbac.sql` | RBAC database and tables |
| `cluster/clickhouse/migrations/012_rbac_seed.sql` | RBAC groups, roles, and group grants |
| `cluster/clickhouse/migrations/013_rbac_grants.sql` | RBAC grants |
| `cluster/identity/kustomization.yaml` | Keycloak secrets, CNPG Cluster, host Service, and realm ConfigMap |
| `cluster/identity/keycloak-host.yaml` | LoadBalancer Service `keycloak-host` on port 8088 |
| `cluster/identity/secrets.yaml` | Keycloak admin and database Secrets |
| `cluster/identity/keycloak-db.yaml` | CloudNativePG Cluster `keycloak-db` |
| `cluster/identity/red-rover-realm.json` | Realm `red-rover` with empty `users` |
| `cluster/charts/values/keycloak.yaml` | Local Keycloak chart overlay |
| `cluster/charts/values/litellm.yaml` | Local LiteLLM chart overlay |
| `cluster/charts/values/metrics-server.yaml` | Clears the GitOps node selector |
| `cluster/charts/values/keda.yaml` | Clears the GitOps node selector |
| `cluster/charts/values/cloudnative-pg.yaml` | Clears the GitOps node selector |
| `cluster/rbac/kustomization.yaml` | RBAC objects in `foundations` |
| `cluster/rbac/workloads.yaml` | RBAC ServiceAccount, ConfigMap, Deployment, ClusterIP Service, host LoadBalancer Service |
| `cluster/inference/` | Leftover raw LiteLLM manifests. Current `up.sh` does not apply them |
| `cluster/hub/kustomization.yaml` | Hub objects in `foundations` |
| `cluster/hub/workloads.yaml` | Hub ServiceAccount, ConfigMap, Deployment, LoadBalancer Service |
| `cluster/foundation/kustomization.yaml` | Foundation objects in `foundations` |
| `cluster/foundation/workloads.yaml` | Foundation ServiceAccount, ConfigMap, Deployment, ClusterIP Service, host LoadBalancer Service |
| `cluster/observability/kustomization.yaml` | Grafana secret, audit dashboard, and Prometheus host Service |
| `cluster/observability/prometheus-host.yaml` | LoadBalancer Service `prometheus-host` on port 9090 |
| `cluster/observability/secrets.yaml` | Grafana admin Secret |
| `cluster/observability/dashboards.yaml` | Audit dashboard ConfigMap |
| `cluster/observability/values/monitoring.yaml` | kube-prometheus-stack values |
| `cluster/observability/values/loki.yaml` | Loki values |
| `cluster/observability/values/tempo.yaml` | Tempo values |
| `cluster/observability/values/collector-gateway.yaml` | Collector gateway values |
| `cluster/observability/values/collector-agent.yaml` | Collector agent values |
| `cluster/observability/values/node-exporter.yaml` | Node exporter values |

`cluster/kustomization.yaml` does not include `cluster/hub`, `cluster/foundation`, `cluster/identity`, or `cluster/rbac`. `install-charts.sh` applies identity. `up.sh` applies RBAC, hub, and foundation after those images are built.

## Admin

| Path | Role |
| --- | --- |
| `admin/package.json` | `red-rover-local-admin`. Scripts: dev, build, preview |
| `admin/package-lock.json` | Lockfile used by the image `npm ci` |
| `admin/Dockerfile` | Node 22 build, then `node server.mjs` |
| `admin/.dockerignore` | Excludes `node_modules` and `dist` |
| `admin/server.mjs` | Static UI, proxies, status, ontology, observability, design docs, optional Keycloak password grant |
| `admin/vite.config.ts` | Dev server 4181 proxies `/api` to 4180 |
| `admin/index.html` | Workbench HTML shell |
| `admin/tsconfig.json` | TypeScript config |
| `admin/src/main.tsx` | React mount |
| `admin/src/App.tsx` | Hash routes, nav, and auth user rail |
| `admin/src/store.tsx` | Status, product trees, registry dial, chat session, auth flags |
| `admin/src/api.ts` | JSON fetch helper and scope payload |
| `admin/src/types.ts` | Workbench record types |
| `admin/src/styles.css` | Workbench styles |
| `admin/src/vite-env.d.ts` | Vite client types |
| `admin/src/pages/ChatPage.tsx` | Chat, attach, resume, save evaluation |
| `admin/src/pages/RegistryPage.tsx` | Capability graph and registry queries |
| `admin/src/pages/KnowledgePage.tsx` | Product graph and document reader |
| `admin/src/pages/OntologyPage.tsx` | Foundation and product ontology |
| `admin/src/pages/DesignPage.tsx` | Sibling `.docs` reader |
| `admin/src/pages/EvaluationsPage.tsx` | Evaluation definitions and executions |
| `admin/src/pages/ObservabilityPage.tsx` | Sampled telemetry |
| `admin/src/pages/AuditPage.tsx` | Audit rows |
| `admin/src/lib/documents.ts` | Attach wrap, hub ids, Markdown render |
| `admin/src/lib/runs.ts` | Run text, citations, step state |
| `admin/src/lib/evals.ts` | Evaluation payload from a completed run |
| `admin/src/lib/stages.ts` | Collections, stages, knowledge layers |
| `admin/src/components/ScopeDial.tsx` | Namespace and generation |
| `admin/src/components/DocumentCard.tsx` | Attached or written document card |
| `admin/src/assets/red-rover.png` | Wordmark |
| `admin/src/assets/rover-agent.png` | Chat empty-state image and favicon |

## Package dependencies

Admin runtime: React, React DOM, `@xyflow/react`.

Admin dev: TypeScript, Vite, React plugin, React types.
