# Keycloak admin setup

Use this after `./scripts/up.sh` has installed the local application stack and Keycloak is reachable.

Default Keycloak admin login:

| Field | Value |
| --- | --- |
| URL | http://127.0.0.1:8088 |
| Console | http://127.0.0.1:8088/admin |
| Username | `admin` |
| Password | `local-keycloak-admin` |
| Realm | `red-rover` |

Realm import already contains clients `document-hub`, `semantic-gateway`, `agent-harness`, `rbac`, `grafana`, `foundation`, and `foundation-admin`. It contains no users.

## 1. Sign in to the Keycloak admin console

Open http://127.0.0.1:8088/admin and sign in with `admin` / `local-keycloak-admin`. Select realm `red-rover`.

## 2. Set the `foundation-admin` client secret and service-account roles

1. Open Clients → `foundation-admin`.
2. Open the Credentials tab.
3. Copy or regenerate the client secret.
4. Open the Service account roles tab.
5. Assign client roles from `realm-management`: `manage-users`, `view-users`, and `query-users`.
6. Create or update Kubernetes Secret `foundation-admin` in namespace `foundations` with key `client_secret` set to that value.
7. Restart Deployment `foundation` so the process reads the secret.

```sh
kubectl -n foundations create secret generic foundation-admin \
  --from-literal=client_secret='PASTE_SECRET' \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n foundations rollout restart deployment/foundation
```

## 3. Create the first Red Rover admin user

1. Open Users → Add user.
2. Set ID to `user-187` if the console allows it. That id matches RBAC `bootstrapAdmins`. If the console assigns a UUID, copy that id and use it as `sub` below.
3. Username: `rr-admin`.
4. Email: any local address.
5. Enable the user.
6. Attributes: add `environment` = `acme-primary`.
7. Credentials: set a password. Turn Temporary off for this first admin so the operator can sign in without a password-change loop.

## 4. Create the matching RBAC operator row

Password-grant a token for that user against client `foundation`:

```sh
TOKEN="$(curl -s -X POST http://127.0.0.1:8088/realms/red-rover/protocol/openid-connect/token \
  -d grant_type=password \
  -d client_id=foundation \
  -d username=rr-admin \
  -d password='THE_PASSWORD' | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')"
```

Write the RBAC catalog row. Use the Keycloak user id as `sub`:

```sh
curl -s -X PUT http://127.0.0.1:8084/v1/users \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "sub": "user-187",
    "id": "USR-OP",
    "groups": ["GRP-foundation-operator"],
    "roles": ["ROL-operator"],
    "grants": [],
    "denies": []
  }'
```

If the Keycloak user id is not `user-187`, put that id in `sub`. The first PUT succeeds while RBAC has no admin user and the caller subject is in `RBAC_BOOTSTRAP_ADMINS`. After this row exists, later users are created in the foundation UI.

## 5. Sign in to the foundation application

Open http://127.0.0.1:8085 and sign in as `rr-admin`. Open Users and add Acme users. Each created user receives a temporary password and must change it at first login.

## What this setup does not do

Client applications call document-hub, semantic-gateway, and harness on those services’ own interfaces. They do not use this admin console. RBAC groups and roles are already seeded. This manual creates the confidential client secret, the service-account roles, and the first Red Rover admin only.
