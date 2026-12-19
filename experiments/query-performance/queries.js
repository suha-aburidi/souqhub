// Statements used by the customer site and the store dashboards. Store 1 is the
// largest store, with 12% of all orders.
const product = `SELECT p.id, p.title, p.price, p.stock_qty, s.name, s.currency
FROM products p JOIN stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id`;

module.exports = {
  catalogueNewest: `${product}
WHERE p.is_active=1
ORDER BY p.created_at DESC, p.id DESC LIMIT 25`,

  cataloguePrice: `${product}
WHERE p.is_active=1 AND p.category='Books' AND s.currency='JOD'
ORDER BY p.price, p.id LIMIT 25`,

  catalogueStore: `${product}
WHERE p.is_active=1 AND p.store_id=1
ORDER BY p.created_at DESC, p.id DESC LIMIT 25`,

  titleLike: `SELECT id, title FROM products
WHERE is_active=1 AND title LIKE '%yoga mat%'
ORDER BY id LIMIT 24`,

  customerOrders: `SELECT id, order_number, status, total, created_at FROM orders
WHERE customer_id=1 AND store_id=1 AND tenant_id=1
ORDER BY id DESC LIMIT 21`,

  // The same question with one optimizer choice switched off.
  customerOrdersHint: `SELECT /*+ NO_INDEX_MERGE(orders) */ id, order_number, status, total, created_at FROM orders
WHERE customer_id=1 AND store_id=1 AND tenant_id=1
ORDER BY id DESC LIMIT 21`,

  storeRecent: `SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=1
ORDER BY created_at DESC, id DESC LIMIT 20`,

  // Store 200 is the smallest, with about a hundred orders.
  smallStoreRecent: `SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=200
ORDER BY created_at DESC, id DESC LIMIT 20`,

  storePageOffset: `SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=1
ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000`,

  // The same page. The values are the last row of the page before it (seed 42).
  storePageKeyset: `SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=1 AND (created_at < '2025-06-14 21:15:07' OR (created_at = '2025-06-14 21:15:07' AND id < 363655))
ORDER BY created_at DESC, id DESC LIMIT 20`,

  storePaid: `SELECT id, order_number, total, created_at FROM orders
WHERE store_id=1 AND status='paid' AND created_at >= '2026-08-14'
ORDER BY created_at DESC, id DESC LIMIT 50`,

  storeRevenue: `SELECT COUNT(*) AS orders_, SUM(total) AS revenue FROM orders
WHERE store_id=1 AND created_at >= '2026-08-14'`,

  dayFunction: `SELECT COUNT(*) AS orders_ FROM orders
WHERE store_id=1 AND DATE(created_at)='2026-08-20'`,

  dayRange: `SELECT COUNT(*) AS orders_ FROM orders
WHERE store_id=1 AND created_at >= '2026-08-20' AND created_at < '2026-08-21'`,

  orderNumber: `SELECT id, store_id, status, total FROM orders
WHERE order_number='S001-00000001'`,

  bestSellers: `SELECT p.id, p.title, SUM(i.quantity) AS sold
FROM orders o JOIN order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id
WHERE o.store_id=1 AND o.created_at >= '2026-08-14'
GROUP BY p.id, p.title ORDER BY sold DESC, p.id LIMIT 10`,
};
