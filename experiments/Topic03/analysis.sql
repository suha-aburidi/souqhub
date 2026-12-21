START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT DATABASE() AS db_name,VERSION() AS mysql_version,NOW() AS server_time,@@transaction_isolation AS isolation_level;
SELECT table_name AS tbl, engine AS storage_engine,data_length AS data_bytes,index_length AS secondary_bytes
FROM information_schema.tables WHERE table_schema=DATABASE() ORDER BY data_length+index_length DESC;
SELECT 'tenants' AS tbl, COUNT(*) AS exact_rows FROM tenants
UNION ALL
SELECT 'stores' AS tbl, COUNT(*) AS exact_rows FROM stores
UNION ALL
SELECT 'customers' AS tbl, COUNT(*) AS exact_rows FROM customers
UNION ALL
SELECT 'products' AS tbl, COUNT(*) AS exact_rows FROM products
UNION ALL
SELECT 'orders' AS tbl, COUNT(*) AS exact_rows FROM orders
UNION ALL
SELECT 'order_items' AS tbl, COUNT(*) AS exact_rows FROM order_items
UNION ALL
SELECT 'payments' AS tbl, COUNT(*) AS exact_rows FROM payments
UNION ALL
SELECT 'events' AS tbl, COUNT(*) AS exact_rows FROM events;
SELECT table_name AS child_tbl,column_name AS child_col,referenced_table_name AS parent_tbl,referenced_column_name AS parent_col
FROM information_schema.key_column_usage WHERE table_schema=DATABASE() AND referenced_table_name IS NOT NULL ORDER BY 1,2;
SELECT t.id AS tenant_key, COUNT(s.id) AS stores_n FROM tenants t LEFT JOIN stores s ON s.tenant_id=t.id GROUP BY t.id ORDER BY t.id;
SELECT tenant_id AS owner_id, id AS store_key FROM stores ORDER BY id;
SELECT tenant_id AS order_tenant,store_id AS order_store,DATE_FORMAT(created_at,'%Y-%m') AS period_key,COUNT(*) AS n,
MIN(created_at) AS earliest,MAX(created_at) AS latest FROM orders GROUP BY tenant_id,store_id,period_key ORDER BY 1,2,3;
SELECT tenant_id AS event_tenant,store_id AS event_store,DATE_FORMAT(occurred_at,'%Y-%m') AS period_key,COUNT(*) AS n,
MIN(occurred_at) AS earliest,MAX(occurred_at) AS latest FROM events GROUP BY tenant_id,store_id,period_key ORDER BY 1,2,3;
COMMIT;
