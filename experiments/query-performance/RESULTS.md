# Topic 01 measured results

MySQL 8.0.46-0ubuntu0.24.04.4, buffer pool 1024 MB. 1,200,000 orders, 2,879,954 order items, 12,018 products, 299,995 customers (course kit, scale 0.2, seed 42).

Time is the median of 9 warm runs seen by the client, with the range in brackets. Rows read is the sum of the Handler_read counters for one execution.

| Query | Time ms | Rows read | Rows returned |
|---|---:|---:|---:|
| catalogueNewest | 9.52 (8.55 to 16.1) | 12,045 | 25 |
| cataloguePrice | 3.91 (3.47 to 4.84) | 1,830 | 25 |
| catalogueStore | 1.56 (1.36 to 2.08) | 511 | 25 |
| titleLike | 1.36 (1.15 to 1.70) | 1,557 | 24 |
| customerOrders | 36.2 (33.7 to 61.5) | 146,315 | 21 |
| customerOrdersHint | 1.56 (0.78 to 4.05) | 21 | 21 |
| storeRecent | 232 (222 to 252) | 144,062 | 20 |
| smallStoreRecent | 1.32 (1.08 to 3.05) | 107 | 20 |
| storePageOffset | 240 (234 to 258) | 144,062 | 20 |
| storePageKeyset | 209 (205 to 217) | 144,062 | 20 |
| storePaid | 196 (190 to 200) | 144,062 | 50 |
| storeRevenue | 183 (174 to 189) | 144,062 | 1 |
| dayFunction | 178 (174 to 198) | 144,062 | 1 |
| dayRange | 179 (173 to 184) | 144,062 | 1 |
| orderNumber | 315 (306 to 321) | 1,200,003 | 1 |
| bestSellers | 242 (229 to 257) | 206,305 | 10 |

## catalogueNewest

```sql
SELECT p.id, p.title, p.price, p.stock_qty, s.name, s.currency
FROM products p JOIN stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
WHERE p.is_active=1
ORDER BY p.created_at DESC, p.id DESC LIMIT 25
```

- p: ALL, about 12086 rows (Using where; Using filesort)
- s: eq_ref on PRIMARY, about 1 rows (Using where)

```text
-> Limit: 25 row(s)  (cost=2744 rows=25) (actual time=8.95..8.98 rows=25 loops=1)
    -> Nested loop inner join  (cost=2744 rows=604) (actual time=8.93..8.96 rows=25 loops=1)
        -> Sort: p.created_at DESC, p.id DESC  (cost=1233 rows=12086) (actual time=8.82..8.82 rows=25 loops=1)
            -> Filter: (p.is_active = 1)  (cost=1233 rows=12086) (actual time=0.0748..4.59 rows=11400 loops=1)
                -> Table scan on p  (cost=1233 rows=12086) (actual time=0.0529..3.81 rows=12018 loops=1)
        -> Filter: (s.tenant_id = p.tenant_id)  (cost=0.25 rows=0.05) (actual time=0.00429..0.00437 rows=1 loops=25)
            -> Single-row index lookup on s using PRIMARY (id=p.store_id)  (cost=0.25 rows=1) (actual time=0.00183..0.00185 rows=1 loops=25)
```

## cataloguePrice

```sql
SELECT p.id, p.title, p.price, p.stock_qty, s.name, s.currency
FROM products p JOIN stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
WHERE p.is_active=1 AND p.category='Books' AND s.currency='JOD'
ORDER BY p.price, p.id LIMIT 25
```

- s: ALL, about 200 rows (Using where; Using temporary; Using filesort)
- p: ref on uq_products_store_sku, about 60 rows (Using where)

```text
-> Limit: 25 row(s)  (actual time=3.56..3.57 rows=25 loops=1)
    -> Sort: p.price, p.id, limit input to 25 row(s) per chunk  (actual time=3.56..3.56 rows=25 loops=1)
        -> Stream results  (cost=444 rows=1.21) (actual time=0.0965..3.46 rows=135 loops=1)
            -> Nested loop inner join  (cost=444 rows=1.21) (actual time=0.0907..3.37 rows=135 loops=1)
                -> Filter: (s.currency = 'JOD')  (cost=20.8 rows=20) (actual time=0.0385..0.172 rows=24 loops=1)
                    -> Table scan on s  (cost=20.8 rows=200) (actual time=0.0331..0.139 rows=200 loops=1)
                -> Filter: ((p.tenant_id = s.tenant_id) and (p.category = 'Books') and (p.is_active = 1))  (cost=15.1 rows=0.0604) (actual time=0.0399..0.132 rows=5.62 loops=24)
                    -> Index lookup on p using uq_products_store_sku (store_id=s.id)  (cost=15.1 rows=60.4) (actual time=0.0225..0.121 rows=66.8 loops=24)
```

## catalogueStore

```sql
SELECT p.id, p.title, p.price, p.stock_qty, s.name, s.currency
FROM products p JOIN stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
WHERE p.is_active=1 AND p.store_id=1
ORDER BY p.created_at DESC, p.id DESC LIMIT 25
```

- s: const on PRIMARY, about 1 rows (Using filesort)
- p: ref on uq_products_store_sku, about 509 rows (Using where)

```text
-> Limit: 25 row(s)  (cost=73.3 rows=25) (actual time=0.568..0.571 rows=25 loops=1)
    -> Sort: p.created_at DESC, p.id DESC, limit input to 25 row(s) per chunk  (cost=73.3 rows=509) (actual time=0.567..0.569 rows=25 loops=1)
        -> Filter: ((p.tenant_id = '1') and (p.is_active = 1))  (cost=73.3 rows=509) (actual time=0.0474..0.482 rows=475 loops=1)
            -> Index lookup on p using uq_products_store_sku (store_id=1)  (cost=73.3 rows=509) (actual time=0.0463..0.439 rows=509 loops=1)
```

## titleLike

```sql
SELECT id, title FROM products
WHERE is_active=1 AND title LIKE '%yoga mat%'
ORDER BY id LIMIT 24
```

- products: index on PRIMARY, about 24 rows (Using where)

```text
-> Limit: 24 row(s)  (cost=2.42 rows=0.267) (actual time=0.11..1.26 rows=24 loops=1)
    -> Filter: ((products.is_active = 1) and (products.title like '%yoga mat%'))  (cost=2.42 rows=0.267) (actual time=0.109..1.25 rows=24 loops=1)
        -> Index scan on products using PRIMARY  (cost=2.42 rows=24) (actual time=0.0243..0.741 rows=1556 loops=1)
```

## customerOrders

```sql
SELECT id, order_number, status, total, created_at FROM orders
WHERE customer_id=1 AND store_id=1 AND tenant_id=1
ORDER BY id DESC LIMIT 21
```

- orders: index_merge on fk_orders_customer,fk_orders_store, about 191 rows (Using intersect(fk_orders_customer,fk_orders_store); Using where; Using filesort)

```text
-> Limit: 21 row(s)  (cost=176 rows=21) (actual time=43.8..43.8 rows=21 loops=1)
    -> Sort: orders.id DESC, limit input to 21 row(s) per chunk  (cost=176 rows=191) (actual time=43.8..43.8 rows=21 loops=1)
        -> Filter: ((orders.tenant_id = 1) and (orders.store_id = 1) and (orders.customer_id = 1))  (cost=176 rows=191) (actual time=0.102..43.5 rows=768 loops=1)
            -> Intersect rows sorted by row ID  (cost=176 rows=191) (actual time=0.0997..43.3 rows=768 loops=1)
                -> Index range scan on orders using fk_orders_customer over (customer_id = 1)  (cost=0.624 rows=768) (actual time=0.0353..0.304 rows=768 loops=1)
                -> Index range scan on orders using fk_orders_store over (store_id = 1)  (cost=109 rows=297066) (actual time=0.00906..35.5 rows=144010 loops=1)
```

## customerOrdersHint

```sql
SELECT /*+ NO_INDEX_MERGE(orders) */ id, order_number, status, total, created_at FROM orders
WHERE customer_id=1 AND store_id=1 AND tenant_id=1
ORDER BY id DESC LIMIT 21
```

- orders: ref on fk_orders_customer, about 768 rows (Using where; Backward index scan)

```text
-> Limit: 21 row(s)  (cost=194 rows=19.1) (actual time=0.235..0.247 rows=21 loops=1)
    -> Filter: ((orders.tenant_id = 1) and (orders.store_id = 1))  (cost=194 rows=19.1) (actual time=0.234..0.243 rows=21 loops=1)
        -> Index lookup on orders using fk_orders_customer (customer_id=1) (reverse)  (cost=194 rows=768) (actual time=0.231..0.237 rows=21 loops=1)
```

## storeRecent

```sql
SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=1
ORDER BY created_at DESC, id DESC LIMIT 20
```

- orders: ref on fk_orders_store, about 297066 rows (Using filesort)

```text
-> Limit: 20 row(s)  (cost=36460 rows=20) (actual time=223..223 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk  (cost=36460 rows=297066) (actual time=223..223 rows=20 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=36460 rows=297066) (actual time=0.318..196 rows=144061 loops=1)
```

## smallStoreRecent

```sql
SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=200
ORDER BY created_at DESC, id DESC LIMIT 20
```

- orders: ref on fk_orders_store, about 106 rows (Using filesort)

```text
-> Limit: 20 row(s)  (cost=37.1 rows=20) (actual time=0.345..0.348 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk  (cost=37.1 rows=106) (actual time=0.344..0.346 rows=20 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=200)  (cost=37.1 rows=106) (actual time=0.0595..0.306 rows=106 loops=1)
```

## storePageOffset

```sql
SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=1
ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000
```

- orders: ref on fk_orders_store, about 297066 rows (Using filesort)

```text
-> Limit/Offset: 20/100000 row(s)  (cost=36460 rows=20) (actual time=420..420 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 100020 row(s) per chunk  (cost=36460 rows=297066) (actual time=411..418 rows=100020 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=36460 rows=297066) (actual time=0.438..351 rows=144061 loops=1)
```

## storePageKeyset

```sql
SELECT id, order_number, status, total, created_at FROM orders
WHERE store_id=1 AND (created_at < '2025-06-14 21:15:07' OR (created_at = '2025-06-14 21:15:07' AND id < 363655))
ORDER BY created_at DESC, id DESC LIMIT 20
```

- orders: ref on fk_orders_store, about 297066 rows (Using where; Using filesort)

```text
-> Limit: 20 row(s)  (cost=17314 rows=20) (actual time=222..222 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk  (cost=17314 rows=297066) (actual time=222..222 rows=20 loops=1)
        -> Filter: ((orders.created_at < TIMESTAMP'2025-06-14 21:15:07') or ((orders.created_at = TIMESTAMP'2025-06-14 21:15:07') and (orders.id < 363655)))  (cost=17314 rows=297066) (actual time=0.258..214 rows=44061 loops=1)
            -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=17314 rows=297066) (actual time=0.257..201 rows=144061 loops=1)
```

## storePaid

```sql
SELECT id, order_number, total, created_at FROM orders
WHERE store_id=1 AND status='paid' AND created_at >= '2026-08-14'
ORDER BY created_at DESC, id DESC LIMIT 50
```

- orders: ref on fk_orders_store, about 297066 rows (Using where; Using filesort)

```text
-> Limit: 50 row(s)  (cost=8167 rows=50) (actual time=204..204 rows=50 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 50 row(s) per chunk  (cost=8167 rows=297066) (actual time=204..204 rows=50 loops=1)
        -> Filter: ((orders.`status` = 'paid') and (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00'))  (cost=8167 rows=297066) (actual time=192..204 rows=1325 loops=1)
            -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=8167 rows=297066) (actual time=0.304..190 rows=144061 loops=1)
```

## storeRevenue

```sql
SELECT COUNT(*) AS orders_, SUM(total) AS revenue FROM orders
WHERE store_id=1 AND created_at >= '2026-08-14'
```

- orders: ref on fk_orders_store, about 297066 rows (Using where)

```text
-> Aggregate: count(0), sum(orders.total)  (cost=26555 rows=1) (actual time=180..180 rows=1 loops=1)
    -> Filter: (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00')  (cost=16654 rows=99012) (actual time=168..180 rows=7501 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=16654 rows=297066) (actual time=0.23..173 rows=144061 loops=1)
```

## dayFunction

```sql
SELECT COUNT(*) AS orders_ FROM orders
WHERE store_id=1 AND DATE(created_at)='2026-08-20'
```

- orders: ref on fk_orders_store, about 297066 rows (Using where)

```text
-> Aggregate: count(0)  (cost=66166 rows=1) (actual time=201..201 rows=1 loops=1)
    -> Filter: (cast(orders.created_at as date) = '2026-08-20')  (cost=36460 rows=297066) (actual time=189..201 rows=235 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=36460 rows=297066) (actual time=0.262..192 rows=144061 loops=1)
```

## dayRange

```sql
SELECT COUNT(*) AS orders_ FROM orders
WHERE store_id=1 AND created_at >= '2026-08-20' AND created_at < '2026-08-21'
```

- orders: ref on fk_orders_store, about 297066 rows (Using where)

```text
-> Aggregate: count(0)  (cost=13353 rows=1) (actual time=189..189 rows=1 loops=1)
    -> Filter: ((orders.created_at >= TIMESTAMP'2026-08-20 00:00:00') and (orders.created_at < TIMESTAMP'2026-08-21 00:00:00'))  (cost=10053 rows=33001) (actual time=179..189 rows=235 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=10053 rows=297066) (actual time=0.246..181 rows=144061 loops=1)
```

## orderNumber

```sql
SELECT id, store_id, status, total FROM orders
WHERE order_number='S001-00000001'
```

- orders: ALL, about 1192694 rows (Using where)

```text
-> Filter: (orders.order_number = 'S001-00000001')  (cost=121520 rows=119269) (actual time=0.151..363 rows=1 loops=1)
    -> Table scan on orders  (cost=121520 rows=1.19e+6) (actual time=0.147..270 rows=1.2e+6 loops=1)
```

## bestSellers

```sql
SELECT p.id, p.title, SUM(i.quantity) AS sold
FROM orders o JOIN order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id
WHERE o.store_id=1 AND o.created_at >= '2026-08-14'
GROUP BY p.id, p.title ORDER BY sold DESC, p.id LIMIT 10
```

- o: ref on fk_orders_store, about 297066 rows (Using where; Using temporary; Using filesort)
- i: ref on fk_items_order, about 2 rows
- p: eq_ref on PRIMARY, about 1 rows

```text
-> Limit: 10 row(s)  (actual time=253..253 rows=10 loops=1)
    -> Sort: sold DESC, p.id, limit input to 10 row(s) per chunk  (actual time=253..253 rows=10 loops=1)
        -> Table scan on <temporary>  (actual time=253..253 rows=509 loops=1)
            -> Aggregate using temporary table  (actual time=253..253 rows=509 loops=1)
                -> Nested loop inner join  (cost=182442 rows=236840) (actual time=182..240 rows=18138 loops=1)
                    -> Nested loop inner join  (cost=99548 rows=236840) (actual time=182..225 rows=18138 loops=1)
                        -> Filter: (o.created_at >= TIMESTAMP'2026-08-14 00:00:00')  (cost=16654 rows=99012) (actual time=182..195 rows=7501 loops=1)
                            -> Index lookup on o using fk_orders_store (store_id=1)  (cost=16654 rows=297066) (actual time=0.256..187 rows=144061 loops=1)
                        -> Index lookup on i using fk_items_order (order_id=o.id)  (cost=0.598 rows=2.39) (actual time=0.00306..0.00372 rows=2.42 loops=7501)
                    -> Single-row index lookup on p using PRIMARY (id=i.product_id)  (cost=0.25 rows=1) (actual time=690e-6..713e-6 rows=1 loops=18138)
```
