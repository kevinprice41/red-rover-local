# Lake

Host MinIO is the local S3 stand-in. Seed runs in Compose service `minio-seed` using `scripts/seed-lake.sh`.

## Buckets

| Bucket | Created by seed | Consumer in this environment |
| --- | --- | --- |
| `red-rover-local-foundation` | yes | hub, graph, seed projections |
| `red-rover-local-products` | yes | hub, graph |
| `red-rover-local-telemetry` | yes | Loki and Tempo |
| `red-rover-local-environment` | yes | none in this repository |

MinIO credentials default to `local-access` / `local-secret`. Cluster workloads reach the S3 API at `http://host.k3d.internal:9000`. The host API is `http://127.0.0.1:9000`. The console is `http://127.0.0.1:9001`.

## Seed source

Compose mounts `${HUB_CORPUS:-../red-rover-hub/corpus}` read-only at `/corpus`. `up.sh` sets `HUB_CORPUS` to `$HUB_DIR/corpus` unless already set.

## Sync

After MinIO answers `aws s3 ls`, seed creates the four buckets, then:

| Source | Destination | `--delete` |
| --- | --- | --- |
| `/corpus/documentation/foundation/` | `s3://red-rover-local-foundation/documentation/foundation/` | yes |
| `/corpus/documentation/clients/` | `s3://red-rover-local-foundation/documentation/clients/` | no |
| `/corpus/documentation/industries/` | `s3://red-rover-local-foundation/documentation/industries/` | no |
| `/corpus/documentation/products/` | `s3://red-rover-local-products/documentation/products/` | yes |
| `/corpus/documentation/projections/` | `s3://red-rover-local-foundation/documentation/projections/` | yes |

If a prefix under `documentation/projections/product/` has no matching `/corpus/documentation/products/<scope>` directory, seed recursively deletes that product projection prefix.

Missing source directories are skipped.

## After seed

`up.sh` waits for projector, runtime, and gateway, then:

1. POSTs projector `http://127.0.0.1:8080/project`
2. Reads hub `/v1/status` products from inside the runtime pod
3. POSTs runtime `/recompute` for each product id

Those calls run before `AUTH=true` sets `REQUIRE_AUTH=true` on the hub. Runtime stays `REQUIRE_AUTH=false` on both profiles.

Chat attach also PUTs a hub document and POSTs hub `/v1/products/<namespace>/project`.

## Persistence

`down.sh` keeps the MinIO volume. `down.sh --volumes` deletes `minio-data`. `make seed` re-runs the seed job and does not start MinIO.
