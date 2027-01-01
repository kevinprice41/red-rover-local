# Local GitOps foundation admin application

## Requirements overview

`red-rover-local` demonstrates a local run of the same solution the platform installs. Flux reconciles GitOps. `up.sh` builds the current sibling code, tags those images `latest`, and imports them into k3d so Flux installs the latest local build.

After setup, the operator follows [`.docs/setup/keycloak-admin.md`](../../setup/keycloak-admin.md), signs in as the Red Rover admin, and creates users in the foundation application.

This enhancement:

1. Builds hub, graph, harness, RBAC, and foundation from sibling checkouts and tags each image `latest`.
2. Starts k3d, installs Flux, and reconciles `red-rover-gitops` overlay `acme-local`.
3. Points laptop Flux at the sibling GitOps checkout, including the current branch.
4. Publishes the foundation UI on `http://127.0.0.1:8085`.
5. Leaves host MinIO as the S3 stand-in.
6. Leaves the Compose workbench on 4180 until a later replacement.
7. Adds the laptop Keycloak setup manual with default login `admin` / `local-keycloak-admin`.

Companion [`red-rover-foundation` `001`](/Users/kevinprice41/Development/RedRover/red-rover-foundation/.docs/tech-design/001/design.md) owns the admin process. Companion [`red-rover-gitops` `004`](/Users/kevinprice41/Development/RedRover/red-rover-gitops/.docs/tech-design/004/design.md) owns the GitOps overlays, hub install, and client traffic.

## Current state

`up.sh` builds `:local` images and applies `cluster/` with `kubectl`. It does not install Flux. Local client identity is `local`. GitOps is not applied. Realm users are empty. Keycloak admin is `admin` / `local-keycloak-admin`.

```mermaid
flowchart LR
  Up["up.sh"]
  Cluster["kubectl apply cluster/"]
  Hub["document-hub :local"]
  Workbench["Compose admin :4180"]

  Up --> Cluster --> Hub
  Up --> Workbench
```

## Target laptop contract

| Item | Value |
| --- | --- |
| Cluster | k3d `red-rover` |
| GitOps overlay | `acme-local` |
| Image tag | `latest` |
| Flux source | sibling `red-rover-gitops` checkout, current branch |
| Client | `acme` |
| Environment | `acme-local` |
| Foundation UI | `http://127.0.0.1:8085` |
| Keycloak | `http://127.0.0.1:8088` |
| Keycloak admin | `admin` / `local-keycloak-admin` |
| Workbench | `http://127.0.0.1:4180` remains |

```mermaid
flowchart TB
  Up["up.sh"]
  Build["build and tag latest"]
  K3d["k3d"]
  Flux["Flux"]
  GitOps["red-rover-gitops acme-local"]
  Manual["Keycloak hand setup"]
  UI["foundation :8085"]

  Up --> Build --> K3d --> Flux --> GitOps
  GitOps --> Manual --> UI
```

`up.sh`:

1. Start MinIO. Seed the lake. Keep the Compose workbench.
2. Build and tag `latest` for hub, graph, harness, RBAC, and foundation. Import those images into k3d.
3. Create or start the cluster with the host ports GitOps NodePorts need, including 8085.
4. Create local Secrets that the laptop overlay expects.
5. Install Flux. Apply the `acme-local` GitRepository and waves, reading the sibling GitOps checkout.
6. Wait until foundation `/readyz` succeeds.
7. Print the foundation URL and the path to the Keycloak setup manual.

Laptop overlay values replace tenant AWS pieces: local images, local Secrets, NodePorts, MinIO endpoint `host.k3d.internal:9000`, issuer `http://127.0.0.1:8088/realms/red-rover` for the browser, in-cluster JWKS, Keycloak hostname strict off.

AUTH-off is no longer a separate laptop profile. The demonstrated solution is the GitOps auth-on Acme shape.

## Required changes

- Rewrite `up.sh` around image `latest` builds, Flux install, and GitOps reconcile
- Add host port 8085
- Stop applying the old `cluster/` workload set as the install path
- Keep MinIO Compose and the workbench
- Add [`.docs/setup/keycloak-admin.md`](../../setup/keycloak-admin.md)
- Teach `status.sh` to probe Flux, Keycloak, RBAC, hub, gateway, harness, and foundation

## New and enhanced

### New

- Laptop Flux install
- `:latest` image build and import
- Foundation NodePort 8085
- Keycloak setup manual

### Enhanced

- `up.sh`, `status.sh`, `k3d.yaml`
- Local documentation of start and status

### Unchanged

- Host MinIO
- Compose admin workbench on 4180
- Sibling repository image builds

## Data model

Laptop Keycloak and ClickHouse `rbac` hold the hand-created admin and later users. No new tables.

## References needed for implementation

| Artifact | Why |
| --- | --- |
| [`red-rover-gitops/.docs/tech-design/004/design.md`](/Users/kevinprice41/Development/RedRover/red-rover-gitops/.docs/tech-design/004/design.md) | `acme-local` overlay and waves |
| [`red-rover-foundation/.docs/tech-design/001/design.md`](/Users/kevinprice41/Development/RedRover/red-rover-foundation/.docs/tech-design/001/design.md) | Admin process |
| [`.docs/setup/keycloak-admin.md`](../../setup/keycloak-admin.md) | Hand setup |
| [`.docs/implementation/bootstrap.md`](../../implementation/bootstrap.md) | Current `up.sh` |
| [`scripts/import-image.sh`](../../../scripts/import-image.sh) | k3d image import |

## Tests

1. `up.sh` builds `:latest` images for hub, graph, harness, RBAC, and foundation.
2. Flux Kustomizations for `acme-local` become Ready.
3. Foundation is reachable at `http://127.0.0.1:8085`.
4. After the manual setup, the Red Rover admin can sign in and add a user.
5. A non-admin user cannot add a user.
6. The Compose workbench still starts on 4180.

## Lint and related checks

- `sh -n` on changed scripts
- Confirm GitOps `acme-local` image tags are `latest`
- Confirm `status.sh` probes foundation

The useful check is that `up.sh` installs the current local code through Flux and GitOps, and that the operator can then create the Keycloak admin credentials and sign in.
