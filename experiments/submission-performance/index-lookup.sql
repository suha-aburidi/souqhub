-- Run on a disposable copy after verifying SELECT @@datadir.
-- Run once. The index remains available for subsequent experiments.
CREATE INDEX ix_g12_order_number ON shopdb.orders(order_number);
USE shopdb;

SET @thread = (SELECT THREAD_ID FROM performance_schema.threads
               WHERE PROCESSLIST_ID = CONNECTION_ID());

SELECT id, store_id, status, total FROM orders IGNORE INDEX (ix_g12_order_number)
WHERE order_number = 'S001-00000001';
SELECT ROWS_EXAMINED, ROWS_SENT, ROUND(TIMER_WAIT / 1e9, 3) AS ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread AND SQL_TEXT LIKE '%IGNORE INDEX (ix_g12_order_number)%'
  AND SQL_TEXT NOT LIKE '%events_statements_history%'
ORDER BY EVENT_ID DESC LIMIT 1;
EXPLAIN ANALYZE SELECT id, store_id, status, total FROM orders IGNORE INDEX (ix_g12_order_number)
WHERE order_number = 'S001-00000001';

SELECT id, store_id, status, total FROM orders FORCE INDEX (ix_g12_order_number)
WHERE order_number = 'S001-00000001';
SELECT ROWS_EXAMINED, ROWS_SENT, ROUND(TIMER_WAIT / 1e9, 3) AS ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread AND SQL_TEXT LIKE '%FORCE INDEX (ix_g12_order_number)%'
  AND SQL_TEXT NOT LIKE '%events_statements_history%'
ORDER BY EVENT_ID DESC LIMIT 1;
EXPLAIN ANALYZE SELECT id, store_id, status, total FROM orders FORCE INDEX (ix_g12_order_number)
WHERE order_number = 'S001-00000001';
