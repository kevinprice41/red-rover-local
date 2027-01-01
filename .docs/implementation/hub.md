# Hub

This repository owns the local document-hub profile. The image and process live in `red-rover-hub`.

## Apply

`up.sh` builds `red-rover/document-hub:local` from `red-rover-hub/deploy/docker/Dockerfile` with context `red-rover-hub`, imports the image, applies `cluster/hub`, restarts the Deployment, and waits.

`cluster/kustomization.yaml` does not include hub.

## Objects

Namespace `foundations`. Kustomization sets that namespace.

| Object | Name |
| --- | --- |
| ServiceAccount | `document-hub` |
| ConfigMap | `document-hub` |
| Deployment | `document-hub` |
| Service | `document-hub` NodePort `30477` |

ConfigMap keys: `environmentId: local`, `foundationBucket: red-rover-local-foundation`, `productBucket: red-rover-local-products`.

## Container

Image `red-rover/document-hub:local`. User 65532. Port 4177. Read-only root. `/tmp` emptyDir.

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
| `REQUIRE_AUTH` | `false` |
| `AWS_ACCESS_KEY_ID` | `local-access` |
| `AWS_SECRET_ACCESS_KEY` | `local-secret` |
| `AWS_DEFAULT_REGION` | `us-east-1` |
| `AWS_ENDPOINT_URL` | `http://host.k3d.internal:9000` |

Readiness `/readyz`. Liveness `/healthz`.

## Service

Cluster port `4177` to container `4177`. NodePort `30477`. Host port `4177`.

Harness local profile uses `DOCUMENT_HUB_URL=http://document-hub.foundations.svc:4177`. Admin Compose uses `HUB_URL=http://host.docker.internal:4177`.

## Auth

`REQUIRE_AUTH` is `false`. The admin client sends no bearer token.
