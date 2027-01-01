# 003 Local Keycloak JWT and RBAC

| Field | Value |
| --- | --- |
| sequence | `003` |
| date | 2027-01-01 |
| title | Local Keycloak JWT and RBAC |
| supersedes | none |
| baseline | [`002`](../002/README.md) accepted design, plus the current laptop cluster with `identity` empty and foundation auth off |
| repository | `red-rover-local` |
| status | implemented |

Repository history: [`../README.md`](../README.md).

## Requirements artifacts

- User request, 2027-01-01: foundation entry points validate JWTs with Keycloak
- User clarification, 2027-01-01: the laptop auth-on profile also runs the RBAC service
- RBAC companion design [`red-rover-rbac/.docs/tech-design/001/`](/Users/kevinprice41/Development/RedRover/red-rover-rbac/.docs/tech-design/001/design.md)
- Hub companion design [`red-rover-hub/.docs/tech-design/001/`](/Users/kevinprice41/Development/RedRover/red-rover-hub/.docs/tech-design/001/design.md)
- GitOps companion [`red-rover-gitops/.docs/tech-design/003/`](/Users/kevinprice41/Development/RedRover/red-rover-gitops/.docs/tech-design/003/design.md)
- Current local cluster and workload pages under [`.docs/implementation/`](../../implementation/README.md)

## Documents

| Document | Contents |
| --- | --- |
| [design.md](design.md) | Laptop Keycloak, RBAC, optional auth-on profile, tests, lint |
| [plan.md](plan.md) | Execution order for this design |

Companion enhancements for the same change:

- `red-rover-rbac/.docs/tech-design/001/`
- `red-rover-hub/.docs/tech-design/001/`
- `red-rover-graph/.docs/tech-design/001/`
- `red-rover-agent-harness/.docs/tech-design/001/`
- `red-rover-gitops/.docs/tech-design/003/`

The default laptop profile keeps `REQUIRE_AUTH=false`. This enhancement adds local Keycloak and local RBAC so an auth-on profile can mint tokens and resolve the same user-specific grants as the tenant cluster.
