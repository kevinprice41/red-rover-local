# 002 Local namespace check

| Field | Value |
| --- | --- |
| sequence | `002` |
| date | 2027-01-01 |
| title | Local namespace check |
| supersedes | none |
| baseline | [`001`](../001/README.md) accepted design, plus the current laptop namespaces, `up.sh`, and `check-namespaces.sh` after the `001` implementation |
| repository | `red-rover-local` |
| status | implemented |

Repository history: [`../README.md`](../README.md).

## Requirements artifacts

- Grill of enhancement `001`, accepted recommendation for the laptop:
  - `up.sh` runs an expanded namespace check that also expects the `foundations` Deployments
- Grill of enhancement `002`:
  - a fresh laptop cluster never creates `apps`, `agents`, `knowledge`, or `inference`
  - leftover-namespace retirement is out of scope because there is no running environment to tear down
  - sibling graph and harness local-build scripts restart and wait in `foundations`
- Kubernetes tab of [`red-rover-foundation/.docs/red-rover-foundation.drawio`](/Users/kevinprice41/Development/RedRover/red-rover-foundation/.docs/red-rover-foundation.drawio)
- Companion `001` and `002` designs in `red-rover-gitops` and `red-rover-platform`

## Documents

| Document | Contents |
| --- | --- |
| [design.md](design.md) | Current bootstrap gap, expanded check, sibling local-build namespaces, tests, lint |

Companion enhancements for the same change:

- `red-rover-gitops/.docs/tech-design/002/`
- `red-rover-platform/.docs/tech-design/002/`

The laptop still copies the tenant namespace contract. This enhancement makes bootstrap prove that contract on a fresh k3d cluster.
