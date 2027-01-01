# Foundation

This repository owns the local foundation admin profile. The image and process live in `red-rover-foundation`.

## Apply

`up.sh` builds `red-rover/foundation:local` from `red-rover-foundation/deploy/docker/Dockerfile` with context `red-rover-foundation`, applies `cluster/foundation`, restarts the Deployment, and waits for `http://127.0.0.1:8085/readyz`.

`cluster/kustomization.yaml` does not include foundation.

## Objects

Namespace `foundations`. Kustomization sets that namespace. Deployment uses `strategy: Recreate`. HTTP probes use `timeoutSeconds: 5`, and a startup probe waits on `/healthz`.

| Object | Name |
| --- | --- |
| ServiceAccount | `foundation` |
| ConfigMap | `foundation` |
| Deployment | `foundation` |
| Service | `foundation` ClusterIP `8080`, `foundation-host` LoadBalancer `8085` |

ConfigMap keys: `clientId: acme`, `environmentId: acme-primary`, `issuerUrl: http://keycloak.identity.svc:8080/realms/red-rover`, `publicIssuerUrl: http://127.0.0.1:8088/realms/red-rover`, `jwksUrl` for that realm certs path, `rbacUrl: http://rbac.foundations.svc:8080`, `keycloakAdminUrl: http://keycloak.identity.svc:8080`.

## Container

Image `red-rover/foundation:local`. User 65532. Port 8080. Read-only root. `/tmp` emptyDir. `REQUIRE_AUTH=true`. Audience `foundation`. Realm `red-rover`. Admin client `foundation-admin`. Secret `foundation-admin` key `client_secret` is optional so the Deployment can become Ready before hand setup. `WEB_ROOT=/app/web`.

Readiness `/readyz`. Liveness `/healthz`.

## Service

Cluster port `8080` to container `8080`. Host LoadBalancer `foundation-host` port `8085`.

The first Red Rover admin and the `foundation-admin` client secret are created by hand after setup. See [`.docs/setup/keycloak-admin.md`](../setup/keycloak-admin.md).
