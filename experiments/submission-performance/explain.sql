EXPLAIN ANALYZE SELECT /* orderNumber */ id, store_id, status, total FROM shopdb.orders
WHERE order_number='S001-00000001';

EXPLAIN ANALYZE SELECT /* storePageOffset */ id, order_number, status, total, created_at FROM shopdb.orders
WHERE store_id=1
ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;

EXPLAIN ANALYZE SELECT /* bestSellers */ p.id, p.title, SUM(i.quantity) AS sold
FROM shopdb.orders o JOIN shopdb.order_items i ON i.order_id=o.id JOIN shopdb.products p ON p.id=i.product_id
WHERE o.store_id=1 AND o.created_at >= '2026-08-14'
GROUP BY p.id, p.title ORDER BY sold DESC, p.id LIMIT 10;

EXPLAIN ANALYZE SELECT /* storeRevenue */ COUNT(*) AS orders_, SUM(total) AS revenue FROM shopdb.orders
WHERE store_id=1 AND created_at >= '2026-08-14';

EXPLAIN ANALYZE SELECT /* dayFunction */ COUNT(*) AS orders_ FROM shopdb.orders
WHERE store_id=1 AND DATE(created_at)='2026-08-20';

EXPLAIN ANALYZE SELECT /* customerOrders */ id, order_number, status, total, created_at FROM shopdb.orders
WHERE customer_id=1 AND store_id=1 AND tenant_id=1
ORDER BY id DESC LIMIT 21;

EXPLAIN ANALYZE SELECT /* catalogueNewest */ p.id, p.title, p.price, p.stock_qty, s.name, s.currency
FROM shopdb.products p JOIN shopdb.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
WHERE p.is_active=1
ORDER BY p.created_at DESC, p.id DESC LIMIT 25;

EXPLAIN ANALYZE SELECT /* dayRange */ COUNT(*) AS orders_ FROM shopdb.orders
WHERE store_id=1 AND created_at >= '2026-08-20' AND created_at < '2026-08-21';

EXPLAIN ANALYZE SELECT /* cataloguePrice */ p.id, p.title, p.price, p.stock_qty, s.name, s.currency
FROM shopdb.products p JOIN shopdb.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
WHERE p.is_active=1 AND p.category='Books' AND s.currency='JOD'
ORDER BY p.price, p.id LIMIT 25;

EXPLAIN ANALYZE SELECT /* storePaid */ id, order_number, total, created_at FROM shopdb.orders
WHERE store_id=1 AND status='paid' AND created_at >= '2026-08-14'
ORDER BY created_at DESC, id DESC LIMIT 50;
