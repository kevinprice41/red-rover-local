# Inference

LiteLLM is the local model gateway. Service DNS is `litellm.foundations.svc:4000`. NodePort is `30400`. Host port is `4000`.

## Workload

Deployment `litellm` in namespace `foundations`. Image `ghcr.io/berriai/litellm:main-latest`. Args `--config /etc/litellm/config.yaml --port 4000 --host 0.0.0.0`. User 65532. Read-only root. Secret `litellm` is loaded with `envFrom`. ConfigMap `litellm-config` mounts `config.yaml` and `audit_callback.py`. `PYTHONPATH` is `/etc/litellm`. OTLP goes to `http://collector-gateway.observability.svc:4317` with service name `litellm`.

Readiness and liveness use `/health/liveliness`.

## Config

Aliases `decision` and `reasoning` both point at `os.environ/LITELLM_UPSTREAM_MODEL`. Master key is `os.environ/LITELLM_MASTER_KEY`. `drop_params` is true. `set_verbose` is false. Callback is `audit_callback.audit_logger`.

## Secret

`apply-inference-secret.sh` sources `.env` when present and writes:

Secret `litellm` in `foundations`:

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

`cluster/kustomization.yaml` applies the LiteLLM Deployment before this secret exists. `up.sh` then creates the secret, later pulls and imports the image, reapplies `cluster/inference`, and restarts the Deployment.

## Audit callback

`audit_callback.py` writes one JSON line to stdout on success and failure, sync and async. Decision is `allow` or `error`. Fields include `red-rover.record=audit`, `red-rover.action=model.usage`, model, token counts, latency, and `at`. Prompts, completions, and keys are omitted. Empty and null fields are dropped. The collector agent tails those stdout lines.

## Checks

`status.sh` does not probe LiteLLM. Admin `/api/status` probes `/health/liveliness`. The workbench rail labels that probe `Models`.
