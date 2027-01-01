# Hub

This repository owns the local document-hub profile. The image and process live in `red-rover-hub`.

## Apply

`up.sh` builds `red-rover/document-hub:local` from `red-rover-hub/deploy/docker/Dockerfile` with context `red-rover-hub`, applies `cluster/hub`, restarts the Deployment, and waits. After lake projection, `up.sh` sets `REQUIRE_AUTH=true` plus issuer, JWKS, RBAC URL, and audience `document-hub`.

`cluster/kustomization.yaml` does not include hub.

## Objects

Namespace `foundations`. Kustomization sets that namespace.

| Object | Name |
| --- | --- |
| ServiceAccount | `document-hub` |
| ConfigMap | `document-hub` |
| Deployment | `document-hub` |
| Service | `document-hub` LoadBalancer `4177` |

ConfigMap keys: `environmentId: acme-primary`, `foundationBucket: red-rover-local-foundation`, `productBucket: red-rover-local-products`, `issuerUrl: http://keycloak.identity.svc:8080/realms/red-rover`, `jwksUrl` for that realm certs path, `rbacUrl: http://rbac.foundations.svc:8080`.

Service `interface` is not in this profile. Clients and harness use `document-hub.foundations.svc:4177`.

## Container

Image `red-rover/document-hub:local`. User 65532. Port 4177. Read-only root. `/tmp` emptyDir. Deployment uses `strategy: Recreate`. HTTP probes use `timeoutSeconds: 5`, and a startup probe waits on `/healthz`.

| Env | Value |
| --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://collector-gateway.observability.svc:4317` |
| `OTEL_SERVICE_NAME` | `document-hub` |
| `PORT` | `4177` |
| `FOUNDATION_BUCKET` | ConfigMap `foundationBucket` |
| `PRODUCT_BUCKET` | ConfigMap `productBucket` |
| `GATEWAY_URL` | `http://semantic-gateway.foundations.svc:8080` |
| `PROJECTOR_URL` | `http://projector.foundations.svc:8080` |
| `ENVIRONMENT_ID` | ConfigMap `environmentId` |
| `REQUIRE_AUTH` | `false` in the manifest |
| `ISSUER_URL` | ConfigMap `issuerUrl` |
| `JWKS_URL` | ConfigMap `jwksUrl` |
| `TOKEN_AUDIENCE` | `document-hub` |
| `RBAC_URL` | ConfigMap `rbacUrl` |
| `AWS_ACCESS_KEY_ID` | `local-access` |
| `AWS_SECRET_ACCESS_KEY` | `local-secret` |
| `AWS_DEFAULT_REGION` | `us-east-1` |
| `AWS_ENDPOINT_URL` | `http://host.rancher-desktop.internal:9000` |

Readiness `/readyz`. Liveness `/healthz`.

## Service

Cluster port `4177` to container `4177`. LoadBalancer host port `4177`.

Harness local profile uses `DOCUMENT_HUB_URL=http://document-hub.foundations.svc:4177`. Admin Compose uses `HUB_URL=http://host.docker.internal:4177`.

## Auth

The manifest leaves `REQUIRE_AUTH=false` so `up.sh` can read hub `/v1/status` during lake projection. After that, `up.sh` sets `REQUIRE_AUTH=true`. The workbench attaches a Keycloak access token only when Compose `AUTH=true` and `AUTH_USER` / `AUTH_PASSWORD` are set.
