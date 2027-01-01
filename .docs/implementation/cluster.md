# Cluster

## k3d

`cluster/k3d.yaml` creates cluster `red-rover` with one server and no agents. Kubernetes API host port is `6550`. Wait timeout is 120 seconds. Kubeconfig is updated and the context is switched.

| Host port | NodePort | Service |
| --- | --- | --- |
| 4177 | 30477 | document-hub |
| 8080 | 30080 | harness control |
| 8081 | 30081 | semantic-gateway |
| 8082 | 30082 | projector |
| 8083 | 30083 | semantic-runtime |
| 8123 | 30123 | ClickHouse HTTP |
| 4000 | 30400 | LiteLLM |
| 3000 | 30300 | Grafana |
| 9090 | 30090 | Prometheus |
| 8088 | 30808 | Keycloak |
| 8084 | 30884 | RBAC |

Host ports 8088 and 8084 are always mapped. `AUTH=true` recreates an existing cluster when either of those ports is unpublished.

## Namespaces

| Namespace | Pod security |
| --- | --- |
| `foundations` | restricted |
| `local` | restricted |
| `local-data` | baseline |
| `data` | baseline |
| `identity` | baseline |
| `observability` | baseline |
| `observability-node` | privileged |

Every namespace has label `red-rover.io/metrics: "true"`. Default `up.sh` creates `identity` and leaves Keycloak unstarted. `AUTH=true` runs Keycloak in `identity`.

## Cluster kustomization

`kubectl apply -k cluster` applies:

- namespaces
- ConfigMap `knowledge-storage` in `foundations`
- ConfigMap `harness` in `foundations`
- ClickHouse kustomization, including the migrate Job
- LiteLLM kustomization

It does not apply hub, graph, harness, Keycloak, RBAC, or observability Helm releases. Those are applied later by `up.sh`.

## Keycloak

`cluster/identity` is applied only when `AUTH=true`. Image `quay.io/keycloak/keycloak:26.8.4`. Args `start-dev --import-realm --http-enabled=true --hostname-strict=false`. Realm file `red-rover-realm.json` is mounted at `/opt/keycloak/data/import`. Admin user `admin` / `local-keycloak-admin`. Readiness and liveness GET `/realms/red-rover`. Service `keycloak` is NodePort `30808`. Cluster DNS is `keycloak.identity.svc:8080`.

Realm `red-rover` has `sslRequired` `none`, access token lifespan 3600, and `users` `[]`. Public clients `document-hub`, `semantic-gateway`, `agent-harness`, and `rbac` enable direct access grants and stamp claim `environment=local`. Confidential client `grafana` has secret `local-grafana-oauth`. Local Grafana generic OAuth stays off.

## RBAC

`cluster/rbac` is applied only when `AUTH=true`. Image `red-rover/rbac:local` is built from sibling `red-rover-rbac`. Namespace `foundations`. Default env `REQUIRE_AUTH=false`. ConfigMap `rbac` sets issuer, JWKS, ClickHouse host, and `bootstrapAdmins` `user-187`. ClickHouse user is `rbac_writer`. Service `rbac` is NodePort `30884`. Cluster DNS is `rbac.foundations.svc:8080`. Readiness `/readyz`. Liveness `/healthz`.

`AUTH=true` later sets `REQUIRE_AUTH=true` on the RBAC Deployment.

## CoreDNS

Pods reach host MinIO as `host.k3d.internal`. `up.sh` patches CoreDNS NodeHosts when that name is missing.
