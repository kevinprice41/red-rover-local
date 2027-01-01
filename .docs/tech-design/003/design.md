# Local Keycloak JWT and RBAC

## Requirements overview

Tenant foundation applications will verify JWTs with cluster Keycloak and resolve grants from the RBAC service. The laptop currently leaves namespace `identity` empty, has no RBAC process, and sets `REQUIRE_AUTH=false`. Default local work stays auth-off. This enhancement adds local Keycloak and local RBAC so an auth-on profile can exercise the same overlay.

## Current state

[`cluster.md`](../../implementation/cluster.md) creates namespace `identity` with no workloads. Hub, gateway, and harness control set `REQUIRE_AUTH=false`. Admin UI sends no bearer token. There is no local issuer and no `rbac` Deployment. Local ClickHouse has no `rbac` database.

## Target laptop contract

| Profile | Auth | Identity | RBAC |
| --- | --- | --- | --- |
| default `up.sh` | `REQUIRE_AUTH=false` | optional | optional |
| `AUTH=true` | `REQUIRE_AUTH=true` | Keycloak `26.8.4` in `identity` | `rbac` in `foundations` |

```mermaid
flowchart LR
  Admin[Admin or curl]
  KC[local Keycloak]
  RBAC[local rbac]
  Hub[document-hub]
  GW[semantic-gateway]
  Harness[harness control]
  CH[ClickHouse rbac]

  Admin -->|"password grant"| KC
  Admin -->|"Bearer JWT"| Hub
  Admin -->|"Bearer JWT"| RBAC
  Hub --> RBAC
  GW --> RBAC
  Harness --> RBAC
  Hub --> KC
  RBAC --> KC
  RBAC --> CH
```

Local issuer: `http://keycloak.identity.svc:8080/realms/red-rover`. Local RBAC: `http://rbac.foundations.svc:8080`.

Reuse the GitOps realm audiences and the RBAC seed users Alex, Blair, Casey, and the operator. Seed products `product-a` and `product-b` match the hub corpus.

Admin UI, when `AUTH=true`, obtains a token for a selected review user and sends `Authorization` on hub, gateway, harness, and rbac calls.

## Required changes

- Add Keycloak under `cluster/identity/`
- Add RBAC Deployment and Service under `cluster/rbac/` or `cluster/foundations/`
- Add ClickHouse migrations for database `rbac` and seed grants
- Import the same realm document shape as GitOps
- Add ConfigMap keys `issuerUrl`, `jwksUrl`, and `rbacUrl` on local hub, knowledge, harness, and rbac
- Teach `up.sh` to start Keycloak and RBAC when `AUTH=true`
- Teach `status.sh` to probe certs and `rbac` `/readyz` in that profile
- Keep default profile auth off

## New and enhanced

### New

- Local Keycloak in `identity`
- Local RBAC in `foundations`
- Local ClickHouse `rbac` schema and seed users
- Auth-on laptop profile
- Admin token helper

### Enhanced

- Local ConfigMaps
- `up.sh` and `status.sh`
- Admin HTTP client headers when auth is on

### Unchanged

- Default `REQUIRE_AUTH=false`
- Namespace list from `001`
- NodePorts for hub, graph, and harness

## Data model

Keycloak stores local identity. ClickHouse `rbac` stores the same grant catalog as the tenant cluster.

## References needed for implementation

| Artifact | Why |
| --- | --- |
| RBAC `001` design | Seed users, schema, API |
| GitOps `003` design | Realm and caller env |
| Hub `001` design | Label enforcement |
| [`cluster/hub/workloads.yaml`](../../../cluster/hub/workloads.yaml) | Current hub auth flag |
| [`.docs/implementation/clickhouse.md`](../../implementation/clickhouse.md) | Local migrate path |

## Tests

1. Default `up.sh` still reports hub, gateway, and harness ready with auth off.
2. `AUTH=true` starts Keycloak and RBAC.
3. Alex can read a product-a requirement and cannot read architecture.
4. Blair can read architecture and cannot read requirements.
5. A nested deny hides architecture under a product-a grant.
6. Alex cannot start `factory.design`.
7. `status.sh` fails the auth-on profile when Keycloak or RBAC is down.

## Lint and related checks

- `sh -n` on changed bootstrap scripts
- Parse new identity and rbac YAML
- Confirm default workloads still set `REQUIRE_AUTH=false`

The useful check is that the auth-on profile resolves user-specific grants from local RBAC and the default profile stays unchanged.
