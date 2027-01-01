# Implementation plan: 003 Local Keycloak JWT and RBAC

This plan executes [`design.md`](design.md). It does not replace that design.

Branch: `tech-design/003`

## Order

1. Add local ClickHouse `rbac` migrations and seed users.
2. Add local Keycloak and RBAC manifests.
3. Gate both behind `AUTH=true`.
4. Point hub, graph, and harness at local issuer and RBAC when auth is on.
5. Update admin token helper, `up.sh`, and `status.sh`.

Default `up.sh` stays auth-off.

## Work

### ClickHouse

Add migrations beside the current local migrate set for database `rbac`, users, tables, and seed rows matching the RBAC design.

### Cluster

- `cluster/identity/` Keycloak `26.8.4` and realm import
- `cluster/rbac/` or foundations manifests for Deployment and Service `rbac`
- ConfigMaps for issuer, JWKS, and `rbacUrl`

Local issuer and JWKS: `http://keycloak.identity.svc:8080/realms/red-rover`.  
Local RBAC: `http://rbac.foundations.svc:8080`.

### Bootstrap

- `up.sh` starts Keycloak and RBAC only when `AUTH=true`, and sets `REQUIRE_AUTH=true` on hub, gateway, harness, and rbac in that profile
- `status.sh` probes certs and `rbac` `/readyz` when `AUTH=true`
- Admin UI obtains a review-user token and sends `Authorization`

## Tests

Run the seven design checks. Default profile must still come up with auth off.

## Checks

- `sh -n` on changed scripts
- Parse new YAML
- Confirm default workloads still set `REQUIRE_AUTH=false`

## Close-out

After implementation: grill, update `.docs/implementation/`, then open the pull request with sequence `003`, date `2027-01-01`, and title `Local Keycloak JWT and RBAC`.
