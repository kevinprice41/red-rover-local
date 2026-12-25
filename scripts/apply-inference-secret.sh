#!/bin/sh
# Materialize the local LiteLLM secret from .env. Provider keys stay on the laptop.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$ROOT/.env"
  set +a
fi

MASTER_KEY="${LITELLM_MASTER_KEY:-local-litellm}"
UPSTREAM="${LITELLM_UPSTREAM_MODEL:-}"

if [ -z "$UPSTREAM" ]; then
  if [ -n "${AWS_ACCESS_KEY_ID:-}" ] && [ -n "${AWS_SECRET_ACCESS_KEY:-}" ]; then
    UPSTREAM="bedrock/${BEDROCK_MODEL_ID:-anthropic.claude-3-5-sonnet-20241022-v2:0}"
  elif [ -n "${ANTHROPIC_API_KEY:-}" ]; then
    UPSTREAM="anthropic/${ANTHROPIC_MODEL_ID:-claude-3-5-sonnet-20241022}"
  elif [ -n "${OPENAI_API_KEY:-}" ]; then
    UPSTREAM="openai/${OPENAI_MODEL_ID:-gpt-4o-mini}"
  else
    UPSTREAM="openai/gpt-4o-mini"
  fi
fi

kubectl -n inference create secret generic litellm \
  --from-literal=LITELLM_MASTER_KEY="$MASTER_KEY" \
  --from-literal=LITELLM_UPSTREAM_MODEL="$UPSTREAM" \
  --from-literal=AWS_ACCESS_KEY_ID="${AWS_ACCESS_KEY_ID:-}" \
  --from-literal=AWS_SECRET_ACCESS_KEY="${AWS_SECRET_ACCESS_KEY:-}" \
  --from-literal=AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-1}" \
  --from-literal=AWS_REGION_NAME="${AWS_DEFAULT_REGION:-us-east-1}" \
  --from-literal=ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY:-}" \
  --from-literal=OPENAI_API_KEY="${OPENAI_API_KEY:-}" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n agents create secret generic litellm \
  --from-literal=LITELLM_API_KEY="$MASTER_KEY" \
  --dry-run=client -o yaml | kubectl apply -f -

echo "LiteLLM upstream model: ${UPSTREAM}"
if [ -z "${AWS_ACCESS_KEY_ID:-}${ANTHROPIC_API_KEY:-}${OPENAI_API_KEY:-}" ]; then
  echo "No provider credentials in .env. LiteLLM is running; model calls fail until you add Bedrock, Anthropic, or OpenAI keys."
fi
