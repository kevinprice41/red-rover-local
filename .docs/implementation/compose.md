# Compose

`docker-compose.yml` project name is `red-rover-local`.

## minio

Image `cgr.dev/chainguard/minio:latest`. Command `server /data --console-address ":9001"`. Ports 9000 and 9001. Volume `minio-data`. Credentials from `MINIO_ROOT_USER` and `MINIO_ROOT_PASSWORD`, defaults `local-access` and `local-secret`.

## minio-seed

Image `amazon/aws-cli:latest`. Depends on MinIO started, not healthy. Runs `scripts/seed-lake.sh`. Mounts the hub corpus read-only at `/corpus`. Restart `no`.

## admin

Build `./admin`. Image `red-rover/local-admin:dev`. Port 4180. Extra host `host.docker.internal:host-gateway`. Depends on MinIO started.

Compose sets `KEYCLOAK_URL` to `http://host.docker.internal:8088`, `RBAC_URL` to `http://host.docker.internal:8084`, `AUTH` default `false`, and empty `AUTH_USER` / `AUTH_PASSWORD` unless the environment or `.env` supplies them. `up.sh` exports `AUTH` before Compose starts admin.

Mounts sibling docs read-only:

- `../red-rover-hub/.docs` at `/docs/hub`
- `../red-rover-graph/.docs` at `/docs/graph`
- `../red-rover-agent-harness/.docs` at `/docs/harness`

The admin image builds the Vite app and serves `dist` from `server.mjs`.

## Volumes

`minio-data` persists until `down.sh --volumes`.
