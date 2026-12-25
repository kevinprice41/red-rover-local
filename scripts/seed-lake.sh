#!/bin/sh
# Create the local document buckets and copy the hub seed corpus into them.
set -eu

FOUNDATION_BUCKET="${FOUNDATION_BUCKET:-red-rover-local-foundation}"
PRODUCT_BUCKET="${PRODUCT_BUCKET:-red-rover-local-products}"
TELEMETRY_BUCKET="${TELEMETRY_BUCKET:-red-rover-local-telemetry}"
ENVIRONMENT_BUCKET="${ENVIRONMENT_BUCKET:-red-rover-local-environment}"
USER_NAME="${MINIO_ROOT_USER:-local-access}"
PASSWORD="${MINIO_ROOT_PASSWORD:-local-secret}"
ENDPOINT="${MINIO_ENDPOINT:-http://minio:9000}"

export AWS_ACCESS_KEY_ID="$USER_NAME"
export AWS_SECRET_ACCESS_KEY="$PASSWORD"
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-1}"
export AWS_EC2_METADATA_DISABLED=true

aws_s3() {
  aws --endpoint-url "$ENDPOINT" s3 "$@"
}

i=0
until aws_s3 ls >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 30 ]; then
    echo "MinIO did not become ready at ${ENDPOINT}" >&2
    exit 1
  fi
  sleep 2
done

aws_s3 mb "s3://${FOUNDATION_BUCKET}" >/dev/null 2>&1 || true
aws_s3 mb "s3://${PRODUCT_BUCKET}" >/dev/null 2>&1 || true
aws_s3 mb "s3://${TELEMETRY_BUCKET}" >/dev/null 2>&1 || true
aws_s3 mb "s3://${ENVIRONMENT_BUCKET}" >/dev/null 2>&1 || true

if [ -d /corpus/documentation/foundation ]; then
  aws_s3 sync --delete /corpus/documentation/foundation/ "s3://${FOUNDATION_BUCKET}/documentation/foundation/"
fi
for layer in clients industries; do
  if [ -d "/corpus/documentation/$layer" ]; then
    aws_s3 sync "/corpus/documentation/$layer/" "s3://${FOUNDATION_BUCKET}/documentation/$layer/"
  fi
done
if [ -d /corpus/documentation/products ]; then
  aws_s3 sync --delete /corpus/documentation/products/ "s3://${PRODUCT_BUCKET}/documentation/products/"
fi
if [ -d /corpus/documentation/projections ]; then
  aws_s3 sync --delete /corpus/documentation/projections/ "s3://${FOUNDATION_BUCKET}/documentation/projections/"
fi
# Drop published generations for products that are no longer in the seed.
aws_s3 ls "s3://${FOUNDATION_BUCKET}/documentation/projections/product/" | awk '/PRE/ {print $2}' | tr -d '/' | while read -r scope; do
  [ -n "$scope" ] || continue
  if [ ! -d "/corpus/documentation/products/${scope}" ]; then
    aws_s3 rm --recursive "s3://${FOUNDATION_BUCKET}/documentation/projections/product/${scope}/"
  fi
done

echo "seeded ${FOUNDATION_BUCKET}, ${PRODUCT_BUCKET}, ${TELEMETRY_BUCKET}, and ${ENVIRONMENT_BUCKET}"
