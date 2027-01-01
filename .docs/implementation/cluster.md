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
| 8085 | 30885 | foundation |

`up.sh` recreates an existing cluster when host ports 8085, 8088, 8084, or 3000 are unpublished.

## Namespaces

| Namespace | Pod security |
| --- | --- |
| `foundations` | restricted |
| `acme` | restricted |
| `acme-data` | baseline |
| `data` | baseline |
| `identity` | baseline |
| `observability` | baseline |
| `observability-node` | privileged |

Every namespace has label `red-rover.io/metrics: "true"`. Namespaces `acme` and `acme-data` also have `red-rover.io/client: acme`. Chart install creates `cnpg-system` and `keda`.

## Cluster kustomization

`kubectl apply -k cluster` applies:

- namespaces
- ConfigMap `knowledge-storage` in `foundations`
- ConfigMap `harness` in `foundations`
- ClickHouse kustomization, including the migrate Job

It does not apply hub, foundation, graph, harness, identity, RBAC, LiteLLM, or observability Helm releases. Those are applied later by `up.sh` and `install-charts.sh`.

ConfigMaps `knowledge-storage` and `harness` set `clientId: acme` and `environmentId: acme-primary`.

## Keycloak

`install-charts.sh` applies `cluster/identity`, waits for CloudNativePG Cluster `keycloak-db`, then Helm-installs GitOps chart `keycloak`.

`cluster/identity` holds Secrets `keycloak-admin` (`admin` / `local-keycloak-admin`) and `keycloak-db` (`keycloak` / `local-keycloak-db`), Cluster `keycloak-db` with one instance, Postgres 17, 2Gi default storage, no node selector, `max_connections` 100, and ConfigMap `realm-red-rover` generated from `red-rover-realm.json`.

Local chart overlay `cluster/charts/values/keycloak.yaml` sets `http.relativePath: /`, hostname strict off, Ingress disabled, NodePort `30808`, and empty node selector. Chart default relative path is `/auth`. Local Keycloak therefore serves realm URLs at `/realms/red-rover`.

GitOps Service `keycloak` is applied after the chart so cluster DNS stays `keycloak.identity.svc:8080`. The chart Service name is `keycloak-http`.

Realm `red-rover` has `users` `[]`. Public clients `document-hub`, `semantic-gateway`, `agent-harness`, `rbac`, and `foundation` enable direct access grants. Environment claim comes from user attribute `environment`. Confidential client `foundation-admin` has service accounts enabled and no realm-management roles in the import. Confidential client `grafana` has secret `local-grafana-oauth`. Local Grafana generic OAuth stays off.

Hand setup is [`.docs/setup/keycloak-admin.md`](../setup/keycloak-admin.md).

## RBAC

`up.sh` builds `red-rover/rbac:local` and applies `cluster/rbac`. Namespace `foundations`. Env `REQUIRE_AUTH=true`. ConfigMap `rbac` sets issuer, JWKS, ClickHouse host, and `bootstrapAdmins` `user-187`. ClickHouse user is `rbac_writer`. Service `rbac` is NodePort `30884`. Cluster DNS is `rbac.foundations.svc:8080`. Readiness `/readyz`. Liveness `/healthz`.

## Foundation

`up.sh` builds `red-rover/foundation:local` and applies `cluster/foundation`. Details in [foundation.md](foundation.md).

## CoreDNS

Pods reach host MinIO as `host.k3d.internal`. `up.sh` patches CoreDNS NodeHosts when that name is missing.
