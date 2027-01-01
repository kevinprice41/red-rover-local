-- Create SQL users so later GRANT files can update them.
-- Users declared in users.xml are readonly and reject GRANT.
CREATE USER IF NOT EXISTS product_writer IDENTIFIED BY 'local-product-writer';
CREATE USER IF NOT EXISTS telemetry_writer IDENTIFIED BY 'local-telemetry-writer';
CREATE USER IF NOT EXISTS audit_writer IDENTIFIED BY 'local-audit-writer';
CREATE USER IF NOT EXISTS exporter IDENTIFIED BY 'local-exporter';
CREATE USER IF NOT EXISTS grafana IDENTIFIED BY 'local-grafana';
CREATE USER IF NOT EXISTS loom_writer IDENTIFIED BY 'local-loom-writer';
CREATE USER IF NOT EXISTS knowledge_writer IDENTIFIED BY 'local-knowledge-writer';
CREATE USER IF NOT EXISTS knowledge_reader IDENTIFIED BY 'local-knowledge-reader';
CREATE USER IF NOT EXISTS agents_writer IDENTIFIED BY 'local-agents-writer';
CREATE USER IF NOT EXISTS agents_reader IDENTIFIED BY 'local-agents-reader';
CREATE USER IF NOT EXISTS evals_writer IDENTIFIED BY 'local-evals-writer';
CREATE USER IF NOT EXISTS evals_reader IDENTIFIED BY 'local-evals-reader';
CREATE USER IF NOT EXISTS rbac_writer IDENTIFIED BY 'local-rbac-writer';
CREATE USER IF NOT EXISTS rbac_reader IDENTIFIED BY 'local-rbac-reader';
CREATE USER IF NOT EXISTS backup IDENTIFIED BY 'local-backup';

ALTER USER exporter SETTINGS readonly = 1;
ALTER USER grafana SETTINGS readonly = 1;
ALTER USER knowledge_reader SETTINGS readonly = 1;
ALTER USER agents_reader SETTINGS readonly = 1;
ALTER USER evals_reader SETTINGS readonly = 1;
ALTER USER rbac_reader SETTINGS readonly = 1;
