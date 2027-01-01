#!/bin/sh
# Apply pending ClickHouse migrations. Safe to re-run.
# Applied files are append-only. A later schema change is a new numbered file.
set -eu

HOST="${CLICKHOUSE_HOST:-clickhouse-data.data.svc.cluster.local}"
USER_NAME="${CLICKHOUSE_USER:-schema_migrator}"
DIR="${MIGRATIONS_DIR:-/migrations}"

ch() {
  clickhouse-client --host "$HOST" --user "$USER_NAME" --password "$CLICKHOUSE_PASSWORD" "$@"
}

ensure_user() {
  name="$1"
  password="$2"
  profile="$3"
  if [ -z "$password" ]; then
    echo "missing password for ${name}" >&2
    exit 1
  fi
  echo "ensure user ${name}"
  ch --query "CREATE USER IF NOT EXISTS ${name} HOST ANY IDENTIFIED WITH plaintext_password BY '${password}' SETTINGS PROFILE ${profile}"
}

echo "waiting for ClickHouse at ${HOST}"
i=0
until ch --query "SELECT 1" >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "ClickHouse did not become ready" >&2
    exit 1
  fi
  sleep 5
done

# SQL users, not users.xml, so the GRANT migrations can apply.
ensure_user product_writer "${product_writer:-}" default
ensure_user telemetry_writer "${telemetry_writer:-}" default
ensure_user audit_writer "${audit_writer:-}" default
ensure_user exporter "${exporter:-}" readonly
ensure_user grafana "${grafana:-}" readonly
ensure_user loom_writer "${loom_writer:-}" default
ensure_user knowledge_writer "${knowledge_writer:-}" default
ensure_user knowledge_reader "${knowledge_reader:-}" readonly
ensure_user agents_writer "${agents_writer:-}" default
ensure_user agents_reader "${agents_reader:-}" readonly
ensure_user evals_writer "${evals_writer:-}" default
ensure_user evals_reader "${evals_reader:-}" readonly
ensure_user rbac_writer "${rbac_writer:-}" default
ensure_user rbac_reader "${rbac_reader:-}" readonly
ensure_user backup "${backup:-}" default

ch --query "
CREATE TABLE IF NOT EXISTS default.schema_migrations (
  version String,
  applied_at DateTime
) ENGINE = MergeTree ORDER BY version
"

applied=0
for file in "$DIR"/*.sql; do
  version=$(basename "$file")
  existing=$(ch --query "SELECT version FROM default.schema_migrations WHERE version = '${version}' LIMIT 1")
  if [ -n "$existing" ]; then
    echo "skip ${version}"
    continue
  fi
  echo "apply ${version}"
  ch --multiquery < "$file"
  ch --query "INSERT INTO default.schema_migrations (version, applied_at) VALUES ('${version}', now())"
  applied=$((applied + 1))
done

echo "migrations complete; applied ${applied}"
