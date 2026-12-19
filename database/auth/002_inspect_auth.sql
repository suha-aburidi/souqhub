-- Read-only validation after migration. Does not create users or modify shopdb.
SELECT DATABASE() AS selected_database, VERSION() AS mysql_version;
SELECT TABLE_SCHEMA, TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'souqhub_auth'
ORDER BY TABLE_NAME;
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'souqhub_auth'
ORDER BY TABLE_NAME, ORDINAL_POSITION;
SELECT COUNT(*) AS auth_users FROM souqhub_auth.users;
SELECT COUNT(*) AS merchant_grants FROM souqhub_auth.merchant_store_access;
SELECT COUNT(*) AS customer_links FROM souqhub_auth.customer_store_links;
