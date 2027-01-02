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
4. Open the Client scopes tab. Add `kc-admin-api` as a Default scope. Keycloak 26.8.2 and later reject Admin REST tokens that lack this scope.
5. Open the Service account roles tab.
6. Assign client roles from `realm-management`: `manage-users`, `view-users`, and `query-users`.
7. Create or update Kubernetes Secret `foundation-admin` in namespace `foundations` with key `client_secret` set to that value.
8. Restart Deployment `foundation` so the process reads the secret.

```sh
kubectl -n foundations create secret generic foundation-admin \
  --from-literal=client_secret='PASTE_SECRET' \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n foundations rollout restart deployment/foundation
```

## 3. Allow custom user attributes

Keycloak 26 hides user attributes until unmanaged attributes are enabled. The create-user form has no Attributes fields. Foundation also writes `environment` when it creates later users, so leave this enabled.

1. Open Realm settings → General.
2. Scroll to Unmanaged Attributes. The default is Disabled.
3. Set it to Enabled.
4. Click Save.

## 4. Create the first Red Rover admin user

1. Open Users → Add user.
2. Set ID to `user-187` if the console allows it. That id matches RBAC `bootstrapAdmins`. The console usually assigns a UUID. Copy that id from the user Details page and use it as `sub` below.
3. Username: `rr-admin`.
4. Email: any address. A local address is enough.
5. First name and Last name: any values. The default user profile requires both. Empty names make the password grant fail with `Account is not fully set up`.
6. Turn Enabled on.
7. Click Create.

Then add the environment attribute on the saved user:

1. Open the user if the console did not stay on it.
2. Open the Attributes tab.
3. Add key `environment` and value `acme-primary`.
4. Click Save.

Then set a password:

1. Open the Credentials tab.
2. Click Set password.
3. Enter the password twice.
4. Turn Temporary off. Leaving it on forces a password-change screen, and the password grant then fails with `Account is not fully set up`.
5. Click Save. The Credentials tab should list a password credential.

## 5. Create the matching RBAC operator row

The first PUT succeeds only while RBAC has no admin user and the token subject is in `RBAC_BOOTSTRAP_ADMINS`. The local ConfigMap starts with `user-187`. If Keycloak assigned a UUID, set bootstrap to that id and restart RBAC:

```sh
kubectl -n foundations patch configmap rbac --type merge \
  -p '{"data":{"bootstrapAdmins":"PASTE_KEYCLOAK_USER_ID"}}'
kubectl -n foundations rollout restart deployment/rbac
kubectl -n foundations rollout status deployment/rbac
```

Password-grant a token for that user against client `foundation`. Replace `THE_PASSWORD` with the password saved in Credentials:

```sh
TOKEN="$(curl -s -X POST http://127.0.0.1:8088/realms/red-rover/protocol/openid-connect/token \
  -d grant_type=password \
  -d client_id=foundation \
  -d username=rr-admin \
  -d password='THE_PASSWORD' | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')"
```

A `KeyError: 'access_token'` means Keycloak returned an error body. Print it:

```sh
curl -s -X POST http://127.0.0.1:8088/realms/red-rover/protocol/openid-connect/token \
  -d grant_type=password \
  -d client_id=foundation \
  -d username=rr-admin \
  -d password='THE_PASSWORD'
```

| `error_description` | Fix |
| --- | --- |
| `Invalid user credentials` | The password was not saved, or the command still uses the placeholder. |
| `Account is not fully set up` | Fill First name and Last name, and turn Temporary off on the password. |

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

If the Keycloak user id is not `user-187`, put that id in `sub`. After this row exists, later users are created in the foundation UI.

## 6. Sign in to the foundation application

Open http://127.0.0.1:8085 and sign in as `rr-admin`. Open Users and add Acme users. Each created user receives a temporary password and must change it at first login.

## What this setup does not do

Client applications call document-hub, semantic-gateway, and harness on those services’ own interfaces. They do not use this admin console. RBAC groups and roles are already seeded. This manual creates the confidential client secret, the service-account roles, and the first Red Rover admin only.
