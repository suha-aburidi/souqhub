-- Proposal from Topic 02. NOT applied: the course schema is shared, so agree on it first.
-- Run once, as an administrator. Evidence is in README.md and RESULTS.md.

-- C: recent orders, revenue and date filters of one store.
-- It replaces fk_orders_store, because it also starts with store_id.
ALTER TABLE shopdb.orders ADD INDEX idx_orders_store_created (store_id, created_at), DROP INDEX fk_orders_store;

-- A: find an order by its number.
ALTER TABLE shopdb.orders ADD INDEX idx_orders_number (order_number);

-- G: newest active products on the home page and in the catalogue.
ALTER TABLE shopdb.products ADD INDEX idx_products_active_created (is_active, created_at);

-- Undo:
-- ALTER TABLE shopdb.orders ADD INDEX fk_orders_store (store_id), DROP INDEX idx_orders_store_created;
-- ALTER TABLE shopdb.orders DROP INDEX idx_orders_number;
-- ALTER TABLE shopdb.products DROP INDEX idx_products_active_created;
