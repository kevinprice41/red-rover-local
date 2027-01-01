# 004 Local GitOps foundation admin application

| Field | Value |
| --- | --- |
| sequence | `004` |
| date | 2027-01-01 |
| title | Local GitOps foundation admin application |
| supersedes | none |
| baseline | [`003`](../003/README.md) accepted design, plus the current laptop cluster that applies local manifests and does not install Flux |
| repository | `red-rover-local` |
| status | accepted |

Repository history: [`../README.md`](../README.md).

## Requirements artifacts

- User request, 2027-01-01: local demonstrates the same solution as the platform
- Grill, 2027-01-01: local installs Flux and GitOps; `up.sh` builds `:latest` images from current sibling code
- Grill, 2027-01-01: Keycloak admin credentials and the first Red Rover admin are created by hand after setup
- Foundation companion [`red-rover-foundation/.docs/tech-design/001/`](/Users/kevinprice41/Development/RedRover/red-rover-foundation/.docs/tech-design/001/design.md)
- GitOps companion [`red-rover-gitops/.docs/tech-design/004/`](/Users/kevinprice41/Development/RedRover/red-rover-gitops/.docs/tech-design/004/design.md)
- Setup manual [`.docs/setup/keycloak-admin.md`](../../setup/keycloak-admin.md)

## Documents

| Document | Contents |
| --- | --- |
| [design.md](design.md) | Laptop Flux, `:latest` builds, `acme-local`, foundation UI, tests, lint |
| [plan.md](plan.md) | Implementation plan |

Companion enhancements for the same change:

- `red-rover-foundation/.docs/tech-design/001/`
- `red-rover-gitops/.docs/tech-design/004/`

The laptop installs the same GitOps solution as the tenant. After setup, the operator follows the Keycloak manual, signs in as the Red Rover admin, and creates users.
