-- Store 1 in the isolated lab only. Replace the scope when reproducing on another authorized copy.
EXPLAIN ANALYZE
SELECT CAST(d AS CHAR) AS date, orders, sales FROM (
  SELECT DATE(o.created_at) AS d, COUNT(*) AS orders,
         SUM(IF(o.status IN ('paid','fulfilled','shipped','delivered'),o.total,0)) AS sales
  FROM shopdb.orders o WHERE o.tenant_id=1 AND o.store_id=1 AND o.currency='ILS'
  GROUP BY d
) AS daily ORDER BY d;
