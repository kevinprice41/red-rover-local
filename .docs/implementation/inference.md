# Inference

LiteLLM is the local model gateway. Service DNS is `litellm.foundations.svc:4000`. LoadBalancer host port is `4000`.

## Install

`install-charts.sh` Helm-installs GitOps chart `litellm` version `1.110.4` into namespace `foundations` with overlay `cluster/charts/values/litellm.yaml`.

Overlay facts:

| Key | Current value |
| --- | --- |
| `replicaCount` | 1 |
| `nodeSelector` | `null` |
| `podSecurityContext` | `runAsNonRoot`, UID/GID `65532`, `seccompProfile: RuntimeDefault` |
| `securityContext` | `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, drop `ALL` |
| Service | LoadBalancer port 4000 |
| `masterkeySecretName` | `litellm` |
| `masterkeySecretKey` | `LITELLM_MASTER_KEY` |
| `environmentSecrets` | `litellm` |
| models `decision` and `reasoning` | `os.environ/LITELLM_UPSTREAM_MODEL` |
| master key | `os.environ/LITELLM_MASTER_KEY` |
| `drop_params` | true |
| `set_verbose` | false |

Chart values in GitOps set `db.deployStandalone: false`.

## Secret

`apply-inference-secret.sh` sources `.env` when present and writes Secret `litellm` in `foundations`:

- `LITELLM_MASTER_KEY`
- `LITELLM_UPSTREAM_MODEL`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_DEFAULT_REGION`
- `AWS_REGION_NAME`
- `ANTHROPIC_API_KEY`
- `OPENAI_API_KEY`

The same Secret also carries `LITELLM_API_KEY` equal to the master key, so harness pods in `foundations` can read it.

Upstream selection is documented in [config.md](config.md). If no provider key is present, the script still writes `openai/gpt-4o-mini` and prints that model calls fail until credentials are added.

`up.sh` creates this secret before chart install. `install-charts.sh` creates it again immediately before the LiteLLM release.

## Leftover raw manifests

`cluster/inference/` still holds the earlier raw LiteLLM Deployment, Service, ConfigMap, and `audit_callback.py`. Current `cluster/kustomization.yaml` does not include that directory. Current `up.sh` does not apply it. The Helm overlay does not mount the audit callback, so local LiteLLM stdout audit lines from that callback are not part of the live Helm install.

## Checks

`status.sh` does not probe LiteLLM. Admin `/api/status` probes `/health/liveliness`. The workbench rail labels that probe `Models`.
