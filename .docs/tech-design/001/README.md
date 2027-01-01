# 001 Kubernetes namespace structure

| Field | Value |
| --- | --- |
| sequence | `001` |
| date | 2027-01-01 |
| title | Kubernetes namespace structure |
| supersedes | none |
| baseline | [`.docs/implementation/`](../../implementation/README.md) |
| repository | `red-rover-local` |
| status | implemented |

Repository history: [`../README.md`](../README.md).

## Requirements artifacts

- Kubernetes tab of [`red-rover-foundation/.docs/red-rover-foundation.drawio`](/Users/kevinprice41/Development/RedRover/red-rover-foundation/.docs/red-rover-foundation.drawio)
- Reference Architecture tab of the same file, for the Foundation Applications that occupy the foundations namespace

## Documents

| Document | Contents |
| --- | --- |
| [design.md](design.md) | Requirements, current laptop namespaces, target local contract, file changes, DNS, tests, lint |

Companion enhancements for the same change:

- `red-rover-gitops/.docs/tech-design/001/`
- `red-rover-platform/.docs/tech-design/001/`

The laptop cluster copies the tenant workload namespace contract. Local currently has no client product workloads. This design adds the local client application and client data namespaces so the laptop shape matches the tenant shape.
