# Cluster

## Rancher Desktop Kubernetes

`up.sh` expects the Rancher Desktop Kubernetes cluster to already be running. It switches kubectl to context `rancher-desktop` (override `KUBE_CONTEXT`) and waits up to 120 seconds for `/readyz`. It does not create or delete the cluster.

Rancher Desktop publishes LoadBalancer Services on localhost. In-cluster Service ports stay on the cluster contract. Host ports that differ from those Service ports use a second LoadBalancer Service.

| Host port | Service |
| --- | --- |
| 4177 | document-hub |
| 8080 | harness |
| 8081 | semantic-gateway-host |
| 8082 | projector-host |
| 8083 | semantic-runtime-host |
| 8123 | clickhouse-host |
| 4000 | LiteLLM |
| 3000 | Grafana |
| 9090 | prometheus-host |
| 8088 | keycloak-host |
| 8084 | rbac-host |
| 8085 | foundation-host |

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

Local chart overlay `cluster/charts/values/keycloak.yaml` sets `http.relativePath: /`, hostname strict off, Ingress disabled, ClusterIP Service port `8080`, and `nodeSelector: null` so Helm drops the GitOps `workload: app` selector. Overlay `extraEnv` keeps `KC_HOSTNAME_STRICT=false` and the admin Secret refs. The chart already sets `KC_HTTP_ENABLED` and `KC_HEALTH_ENABLED`, so the overlay does not repeat those names. Chart default relative path is `/auth`. Local Keycloak therefore serves realm URLs at `/realms/red-rover`.

`cluster/identity` also applies LoadBalancer Service `keycloak-host` on port `8088`. The chart Service `keycloak-http` stays ClusterIP because it also publishes management port `9000`, which would collide with host MinIO.

GitOps Service `keycloak` is applied after the chart so cluster DNS stays `keycloak.identity.svc:8080`. The chart Service name is `keycloak-http`.

Realm `red-rover` has `users` `[]`. Public clients `document-hub`, `semantic-gateway`, `agent-harness`, `rbac`, and `foundation` enable direct access grants. Environment claim comes from user attribute `environment`. Confidential client `foundation-admin` has service accounts enabled, default client scope `kc-admin-api`, and no realm-management roles in the import. Confidential client `grafana` has secret `local-grafana-oauth`. Local Grafana generic OAuth stays off.

Hand setup is [`.docs/setup/keycloak-admin.md`](../setup/keycloak-admin.md).

## RBAC

`up.sh` builds `red-rover/rbac:local` and applies `cluster/rbac`. Namespace `foundations`. Env `REQUIRE_AUTH=true`. ConfigMap `rbac` sets issuer, public issuer `http://127.0.0.1:8088/realms/red-rover`, JWKS, ClickHouse host, and `bootstrapAdmins` `user-187`. ClickHouse user is `rbac_writer`. Service `rbac` is ClusterIP `8080`. Service `rbac-host` is LoadBalancer `8084`. Cluster DNS is `rbac.foundations.svc:8080`. Readiness `/readyz`. Liveness `/healthz`. Startup probe waits on `/healthz`. HTTP probes use `timeoutSeconds: 5`.

## Foundation

`up.sh` builds `red-rover/foundation:local` and applies `cluster/foundation`. Details in [foundation.md](foundation.md).

## Host DNS

Pods reach host MinIO as `host.rancher-desktop.internal`. Rancher Desktop provides that name. `up.sh` does not patch CoreDNS.
