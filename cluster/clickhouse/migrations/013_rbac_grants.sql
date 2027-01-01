-- Repeat rbac grants so clusters that already applied 004 still receive them.
GRANT CREATE DATABASE, CREATE TABLE, INSERT, SELECT, ALTER DELETE ON rbac.* TO rbac_writer;
GRANT SELECT ON rbac.* TO rbac_reader;
