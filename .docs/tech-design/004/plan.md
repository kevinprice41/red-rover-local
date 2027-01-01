# Implementation plan: 004 Local GitOps foundation admin application

This plan executes [`design.md`](design.md). It does not replace that design.

Branch: `tech-design/004`

Companion plans: `red-rover-foundation/.docs/tech-design/001/plan.md`, `red-rover-gitops/.docs/tech-design/004/plan.md`.

## Order

1. Add host port 8085.
2. Rewrite `up.sh` around `:latest` builds, Flux, and GitOps overlay `acme-local`.
3. Create the local Secrets the overlay expects.
4. Teach `status.sh` to probe Flux and foundation.
5. Keep MinIO and the Compose workbench.

Do this after GitOps `004` lands overlay `acme-local`.

## Work

`up.sh` starts MinIO, seeds the lake, and keeps the workbench. It builds and tags `latest` for hub, graph, harness, RBAC, and foundation, then imports those images. It starts k3d, creates local Secrets, installs Flux, and reconciles the sibling GitOps checkout on the current branch. It waits for foundation `/readyz` and prints `http://127.0.0.1:8085` plus the Keycloak manual path.

Stop applying `cluster/` as the install path. AUTH-off is no longer a separate laptop profile.

## Tests

Cover the six design tests: `:latest` builds, Flux Ready, foundation on 8085, admin add-user after the manual, non-admin refusal, workbench on 4180.

## Checks

- `sh -n` on changed scripts
- Confirm GitOps `acme-local` image tags are `latest`
- Confirm `status.sh` probes foundation

## Close-out

After implementation: grill, update `.docs/implementation/`, then open the pull request with sequence `004`, date `2027-01-01`, and title `Local GitOps foundation admin application`.
