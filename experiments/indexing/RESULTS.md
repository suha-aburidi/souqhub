# Topic 02 measured results

MySQL 8.0.46-0ubuntu0.24.04.4, buffer pool 1024 MB. 1,200,000 orders, 2,879,954 order items, 12,018 products, 299,995 customers (course kit, scale 0.2, seed 42).

Time is the median of 9 warm runs seen by the client, with the range in brackets. Rows read is the sum of the Handler_read counters for one execution.

Use a freshly loaded server. All times before come from the untouched tables. Every case then adds one index and removes it again. Queries are in [queries.js](../query-performance/queries.js), plans before the change in [Topic 01](../query-performance/RESULTS.md).

## Effect on reads

| Index | Query | Before ms | After ms | Rows read before | Rows read after | Speed-up |
|---|---|---:|---:|---:|---:|---:|
| A. Order number | orderNumber | 312 | 0.55 | 1,200,003 | 2 | 562x |
| B. Customer and store | customerOrders | 34.5 | 0.87 | 146,315 | 21 | 39x |
| C. Store and date | storeRecent | 230 | 0.89 | 144,062 | 20 | 257x |
| C. Store and date | smallStoreRecent | 1.02 | 0.61 | 107 | 20 | 1.7x |
| C. Store and date | storeRevenue | 180 | 13.3 | 144,062 | 7,502 | 14x |
| C. Store and date | storePaid | 195 | 1.27 | 144,062 | 127 | 154x |
| C. Store and date | storePageOffset | 248 | 155 | 144,062 | 100,020 | 1.6x |
| C. Store and date | storePageKeyset | 223 | 1.15 | 144,062 | 21 | 193x |
| C. Store and date | dayRange | 194 | 0.67 | 144,062 | 236 | 291x |
| C. Store and date | dayFunction | 194 | 23.5 | 144,062 | 144,062 | 8.3x |
| C. Store and date | bestSellers | 242 | 54.9 | 206,305 | 69,745 | 4.4x |
| D. Same columns, date first | storeRecent | 230 | 0.96 | 144,062 | 124 | 240x |
| D. Same columns, date first | smallStoreRecent | 1.02 | 0.93 | 107 | 107 | 1.1x |
| D. Same columns, date first | storeRevenue | 180 | 197 | 144,062 | 144,062 | 0.9x |
| D. Same columns, date first | dayRange | 194 | 1.00 | 144,062 | 1,949 | 194x |
| E. Store, status and date | storePaid | 195 | 1.23 | 144,062 | 50 | 158x |
| E. Store, status and date | storeRecent | 230 | 213 | 144,062 | 144,062 | 1.1x |
| F. Covering index for revenue | storeRevenue | 180 | 3.45 | 144,062 | 7,502 | 52x |
| F. Covering index for revenue | storeRecent | 230 | 211 | 144,062 | 144,062 | 1.1x |
| G. Newest active products | catalogueNewest | 9.64 | 1.66 | 12,045 | 49 | 5.8x |
| G. Newest active products | catalogueStore | 1.38 | 1.64 | 511 | 511 | 0.8x |
| H. Flag column alone | catalogueNewest | 9.64 | 20.3 | 12,045 | 11,425 | 0.5x |
| I. Category and price | cataloguePrice | 4.01 | 2.39 | 1,830 | 1,830 | 1.7x |
| J. Full text on title | titleLike | 2.18 | 1.70 | 1,557 | 1,557 | 1.3x |
| J. Full text on title | titleMatch | 2.18 | 2.39 | 1,557 | 48 | 0.9x |

## Cost of each index

| Index | Definition | Build s | Size MB | Dropped by MySQL |
|---|---|---:|---:|---|
| A. Order number | `orders (order_number)` | 18.2 | 36.6 | none |
| B. Customer and store | `orders (customer_id, store_id)` | 8.5 | 34.6 | fk_orders_customer |
| C. Store and date | `orders (store_id, created_at)` | 6.0 | 30.6 | fk_orders_store |
| D. Same columns, date first | `orders (created_at, store_id)` | 5.8 | 30.6 | none |
| E. Store, status and date | `orders (store_id, status, created_at)` | 6.7 | 31.6 | none |
| F. Covering index for revenue | `orders (store_id, created_at, total)` | 7.0 | 38.6 | none |
| G. Newest active products | `products (is_active, created_at)` | 0.1 | 0.3 | none |
| H. Flag column alone | `products (is_active)` | 0.1 | 0.2 | none |
| I. Category and price | `products (category, is_active, price)` | 0.1 | 0.3 | none |
| J. Full text on title | `FULLTEXT products (title)` | 1.1 | n/a | none |

## Effect on writes

Median of 5 batches, with the range in brackets.

| Indexes on the copy | Insert 20,000 orders, ms |
|---|---:|
| primary key and the 2 foreign key indexes | 240 (221 to 286) |
| recommended: C instead of the store index, plus A | 296 (290 to 320) |
| with A to F all added | 586 (510 to 636) |

# Plans with the index

## A. Order number

### orderNumber

- orders: ref on x_number, about 1 rows

```text
-> Index lookup on orders using x_number (order_number='S001-00000001')  (cost=0.35 rows=1) (actual time=0.0134..0.0146 rows=1 loops=1)
```

## B. Customer and store

### customerOrders

- orders: ref on x_customer_store, about 768 rows (Using where; Backward index scan)

```text
-> Limit: 21 row(s)  (cost=200 rows=21) (actual time=0.0888..0.0941 rows=21 loops=1)
    -> Filter: (orders.tenant_id = 1)  (cost=200 rows=76.8) (actual time=0.0878..0.092 rows=21 loops=1)
        -> Index lookup on orders using x_customer_store (customer_id=1, store_id=1) (reverse)  (cost=200 rows=768) (actual time=0.0869..0.0898 rows=21 loops=1)
```

## C. Store and date

### storeRecent

- orders: ref on x_store_created, about 301038 rows (Backward index scan)

```text
-> Limit: 20 row(s)  (cost=36857 rows=20) (actual time=0.308..0.312 rows=20 loops=1)
    -> Index lookup on orders using x_store_created (store_id=1) (reverse)  (cost=36857 rows=301038) (actual time=0.307..0.31 rows=20 loops=1)
```

### smallStoreRecent

- orders: ref on x_store_created, about 106 rows (Backward index scan)

```text
-> Limit: 20 row(s)  (cost=37.1 rows=20) (actual time=0.03..0.0503 rows=20 loops=1)
    -> Index lookup on orders using x_store_created (store_id=200) (reverse)  (cost=37.1 rows=106) (actual time=0.0293..0.0486 rows=20 loops=1)
```

### storeRevenue

- orders: range on x_store_created, about 13500 rows (Using index condition)

```text
-> Aggregate: count(0), sum(orders.total)  (cost=7425 rows=1) (actual time=12.9..12.9 rows=1 loops=1)
    -> Index range scan on orders using x_store_created over (store_id = 1 AND '2026-08-14 00:00:00' <= created_at), with index condition: ((orders.store_id = 1) and (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00'))  (cost=6075 rows=13500) (actual time=0.39..12.4 rows=7501 loops=1)
```

### storePaid

- orders: range on x_store_created, about 13500 rows (Using index condition; Using where; Backward index scan)

```text
-> Limit: 50 row(s)  (cost=6075 rows=50) (actual time=0.485..0.508 rows=50 loops=1)
    -> Filter: (orders.`status` = 'paid')  (cost=6075 rows=1929) (actual time=0.484..0.505 rows=50 loops=1)
        -> Index range scan on orders using x_store_created over (store_id = 1 AND '2026-08-14 00:00:00' <= created_at) (reverse), with index condition: ((orders.store_id = 1) and (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00'))  (cost=6075 rows=13500) (actual time=0.479..0.492 rows=127 loops=1)
```

### storePageOffset

- orders: ref on x_store_created, about 301038 rows (Backward index scan)

```text
-> Limit/Offset: 20/100000 row(s)  (cost=36857 rows=20) (actual time=155..155 rows=20 loops=1)
    -> Index lookup on orders using x_store_created (store_id=1) (reverse)  (cost=36857 rows=301038) (actual time=0.504..152 rows=100020 loops=1)
```

### storePageKeyset

- orders: range on x_store_created, about 86845 rows (Using index condition; Backward index scan)

```text
-> Limit: 20 row(s)  (cost=39081 rows=20) (actual time=0.337..0.341 rows=20 loops=1)
    -> Index range scan on orders using x_store_created over (store_id = 1 AND created_at < '2025-06-14 21:15:07') OR (store_id = 1 AND created_at = '2025-06-14 21:15:07' AND id < 363655) (reverse), with index condition: ((orders.store_id = 1) and ((orders.created_at < TIMESTAMP'2025-06-14 21:15:07') or ((orders.created_at = TIMESTAMP'2025-06-14 21:15:07') and (orders.id < 363655))))  (cost=39081 rows=86845) (actual time=0.337..0.339 rows=20 loops=1)
```

### dayRange

- orders: range on x_store_created, about 235 rows (Using where; Using index)

```text
-> Aggregate: count(0)  (cost=72 rows=1) (actual time=0.111..0.111 rows=1 loops=1)
    -> Filter: ((orders.store_id = 1) and (orders.created_at >= TIMESTAMP'2026-08-20 00:00:00') and (orders.created_at < TIMESTAMP'2026-08-21 00:00:00'))  (cost=48.5 rows=235) (actual time=0.0128..0.0999 rows=235 loops=1)
        -> Covering index range scan on orders using x_store_created over (store_id = 1 AND '2026-08-20 00:00:00' <= created_at < '2026-08-21 00:00:00')  (cost=48.5 rows=235) (actual time=0.0112..0.0534 rows=235 loops=1)
```

### dayFunction

- orders: ref on x_store_created, about 301038 rows (Using where; Using index)

```text
-> Aggregate: count(0)  (cost=60833 rows=1) (actual time=41.1..41.1 rows=1 loops=1)
    -> Filter: (cast(orders.created_at as date) = '2026-08-20')  (cost=30729 rows=301038) (actual time=39.7..41.1 rows=235 loops=1)
        -> Covering index lookup on orders using x_store_created (store_id=1)  (cost=30729 rows=301038) (actual time=0.0357..30.7 rows=144061 loops=1)
```

### bestSellers

- o: range on x_store_created, about 13500 rows (Using where; Using index; Using temporary; Using filesort)
- i: ref on fk_items_order, about 2 rows
- p: eq_ref on PRIMARY, about 1 rows

```text
-> Limit: 10 row(s)  (actual time=60..60 rows=10 loops=1)
    -> Sort: sold DESC, p.id, limit input to 10 row(s) per chunk  (actual time=60..60 rows=10 loops=1)
        -> Table scan on <temporary>  (actual time=59.8..59.9 rows=509 loops=1)
            -> Aggregate using temporary table  (actual time=59.8..59.8 rows=509 loops=1)
                -> Nested loop inner join  (cost=25334 rows=32292) (actual time=0.0579..47.4 rows=18138 loops=1)
                    -> Nested loop inner join  (cost=14031 rows=32292) (actual time=0.0539..32.5 rows=18138 loops=1)
                        -> Filter: ((o.store_id = 1) and (o.created_at >= TIMESTAMP'2026-08-14 00:00:00'))  (cost=2729 rows=13500) (actual time=0.0386..3.07 rows=7501 loops=1)
                            -> Covering index range scan on o using x_store_created over (store_id = 1 AND '2026-08-14 00:00:00' <= created_at)  (cost=2729 rows=13500) (actual time=0.037..2.12 rows=7501 loops=1)
                        -> Index lookup on i using fk_items_order (order_id=o.id)  (cost=0.598 rows=2.39) (actual time=0.00304..0.00368 rows=2.42 loops=7501)
                    -> Single-row index lookup on p using PRIMARY (id=i.product_id)  (cost=0.25 rows=1) (actual time=660e-6..683e-6 rows=1 loops=18138)
```

## D. Same columns, date first

### storeRecent

- orders: index on x_created_store, about 81 rows (Using where; Backward index scan)

```text
-> Limit: 20 row(s)  (cost=0.459 rows=19.9) (actual time=0.0431..0.284 rows=20 loops=1)
    -> Filter: (orders.store_id = 1)  (cost=0.459 rows=19.9) (actual time=0.0423..0.281 rows=20 loops=1)
        -> Index scan on orders using x_created_store (reverse)  (cost=0.459 rows=81) (actual time=0.0393..0.27 rows=123 loops=1)
```

### smallStoreRecent

- orders: ref on fk_orders_store, about 106 rows (Using filesort)

```text
-> Limit: 20 row(s)  (cost=37.1 rows=20) (actual time=0.164..0.166 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk  (cost=37.1 rows=106) (actual time=0.163..0.164 rows=20 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=200)  (cost=37.1 rows=106) (actual time=0.0267..0.139 rows=106 loops=1)
```

### storeRevenue

- orders: ref on fk_orders_store, about 292600 rows (Using where)

```text
-> Aggregate: count(0), sum(orders.total)  (cost=12778 rows=1) (actual time=194..194 rows=1 loops=1)
    -> Filter: (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00')  (cost=9766 rows=30127) (actual time=182..194 rows=7501 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=9766 rows=292600) (actual time=0.284..186 rows=144061 loops=1)
```

### dayRange

- orders: range on x_created_store, about 1948 rows (Using where; Using index)

```text
-> Aggregate: count(0)  (cost=442 rows=1) (actual time=0.431..0.431 rows=1 loops=1)
    -> Filter: ((orders.store_id = 1) and (orders.created_at >= TIMESTAMP'2026-08-20 00:00:00') and (orders.created_at < TIMESTAMP'2026-08-21 00:00:00'))  (cost=395 rows=478) (actual time=0.031..0.42 rows=235 loops=1)
        -> Covering index range scan on orders using x_created_store over ('2026-08-20 00:00:00' <= created_at <= '2026-08-21 00:00:00' AND 1 <= store_id)  (cost=395 rows=1948) (actual time=0.0268..0.309 rows=1948 loops=1)
```

## E. Store, status and date

### storePaid

- orders: range on x_store_status_created, about 1325 rows (Using index condition; Backward index scan)

```text
-> Limit: 50 row(s)  (cost=597 rows=50) (actual time=0.296..0.305 rows=50 loops=1)
    -> Index range scan on orders using x_store_status_created over (store_id = 1 AND status = 'paid' AND '2026-08-14 00:00:00' <= created_at) (reverse), with index condition: ((orders.`status` = 'paid') and (orders.store_id = 1) and (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00'))  (cost=597 rows=1325) (actual time=0.295..0.301 rows=50 loops=1)
```

### storeRecent

- orders: ref on fk_orders_store, about 292600 rows (Using filesort)

```text
-> Limit: 20 row(s)  (cost=36013 rows=20) (actual time=232..232 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk  (cost=36013 rows=292600) (actual time=232..232 rows=20 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=36013 rows=292600) (actual time=0.324..206 rows=144061 loops=1)
```

## F. Covering index for revenue

### storeRevenue

- orders: range on x_store_created_total, about 13896 rows (Using where; Using index)

```text
-> Aggregate: count(0), sum(orders.total)  (cost=4209 rows=1) (actual time=2.61..2.61 rows=1 loops=1)
    -> Filter: ((orders.store_id = 1) and (orders.created_at >= TIMESTAMP'2026-08-14 00:00:00'))  (cost=2819 rows=13896) (actual time=0.0377..2.04 rows=7501 loops=1)
        -> Covering index range scan on orders using x_store_created_total over (store_id = 1 AND '2026-08-14 00:00:00' <= created_at)  (cost=2819 rows=13896) (actual time=0.0361..1.33 rows=7501 loops=1)
```

### storeRecent

- orders: ref on fk_orders_store, about 292600 rows (Using filesort)

```text
-> Limit: 20 row(s)  (cost=36013 rows=20) (actual time=224..224 rows=20 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk  (cost=36013 rows=292600) (actual time=224..224 rows=20 loops=1)
        -> Index lookup on orders using fk_orders_store (store_id=1)  (cost=36013 rows=292600) (actual time=0.526..198 rows=144061 loops=1)
```

## G. Newest active products

### catalogueNewest

- p: ref on x_active_created, about 6043 rows (Backward index scan)
- s: eq_ref on PRIMARY, about 1 rows (Using where)

```text
-> Limit: 25 row(s)  (cost=2792 rows=25) (actual time=0.147..0.177 rows=25 loops=1)
    -> Nested loop inner join  (cost=2792 rows=302) (actual time=0.146..0.175 rows=25 loops=1)
        -> Index lookup on p using x_active_created (is_active=1) (reverse)  (cost=677 rows=6043) (actual time=0.14..0.144 rows=25 loops=1)
        -> Filter: (s.tenant_id = p.tenant_id)  (cost=0.25 rows=0.05) (actual time=981e-6..0.00105 rows=1 loops=25)
            -> Single-row index lookup on s using PRIMARY (id=p.store_id)  (cost=0.25 rows=1) (actual time=836e-6..859e-6 rows=1 loops=25)
```

### catalogueStore

- s: const on PRIMARY, about 1 rows (Using filesort)
- p: ref on uq_products_store_sku, about 509 rows (Using where)

```text
-> Limit: 25 row(s)  (cost=75.3 rows=25) (actual time=1.52..1.53 rows=25 loops=1)
    -> Sort: p.created_at DESC, p.id DESC, limit input to 25 row(s) per chunk  (cost=75.3 rows=509) (actual time=1.52..1.52 rows=25 loops=1)
        -> Filter: ((p.tenant_id = '1') and (p.is_active = 1))  (cost=75.3 rows=509) (actual time=0.141..1.28 rows=475 loops=1)
            -> Index lookup on p using uq_products_store_sku (store_id=1)  (cost=75.3 rows=509) (actual time=0.136..1.16 rows=509 loops=1)
```

## H. Flag column alone

### catalogueNewest

- p: ref on x_active, about 6037 rows (Using filesort)
- s: eq_ref on PRIMARY, about 1 rows (Using where)

```text
-> Limit: 25 row(s)  (cost=2789 rows=25) (actual time=22..22 rows=25 loops=1)
    -> Nested loop inner join  (cost=2789 rows=302) (actual time=22..22 rows=25 loops=1)
        -> Sort: p.created_at DESC, p.id DESC  (cost=676 rows=6037) (actual time=22..22 rows=25 loops=1)
            -> Index lookup on p using x_active (is_active=1)  (cost=676 rows=6037) (actual time=0.105..16.7 rows=11400 loops=1)
        -> Filter: (s.tenant_id = p.tenant_id)  (cost=0.25 rows=0.05) (actual time=0.00171..0.00178 rows=1 loops=25)
            -> Single-row index lookup on s using PRIMARY (id=p.store_id)  (cost=0.25 rows=1) (actual time=0.00154..0.00156 rows=1 loops=25)
```

## I. Category and price

### cataloguePrice

- s: ALL, about 200 rows (Using where; Using temporary; Using filesort)
- p: ref on uq_products_store_sku, about 60 rows (Using where)

```text
-> Limit: 25 row(s)  (actual time=2.04..2.04 rows=25 loops=1)
    -> Sort: p.price, p.id, limit input to 25 row(s) per chunk  (actual time=2.04..2.04 rows=25 loops=1)
        -> Stream results  (cost=444 rows=9.22) (actual time=0.0342..1.99 rows=135 loops=1)
            -> Nested loop inner join  (cost=444 rows=9.22) (actual time=0.0319..1.94 rows=135 loops=1)
                -> Filter: (s.currency = 'JOD')  (cost=20.8 rows=20) (actual time=0.0128..0.0834 rows=24 loops=1)
                    -> Table scan on s  (cost=20.8 rows=200) (actual time=0.0107..0.0664 rows=200 loops=1)
                -> Filter: ((p.tenant_id = s.tenant_id) and (p.category = 'Books') and (p.is_active = 1))  (cost=15.1 rows=0.461) (actual time=0.0211..0.0768 rows=5.62 loops=24)
                    -> Index lookup on p using uq_products_store_sku (store_id=s.id)  (cost=15.1 rows=60.4) (actual time=0.0144..0.0703 rows=66.8 loops=24)
```

## J. Full text on title

### titleLike

- products: index on PRIMARY, about 24 rows (Using where)

```text
-> Limit: 24 row(s)  (cost=2.57 rows=0.267) (actual time=0.0569..0.745 rows=24 loops=1)
    -> Filter: ((products.is_active = 1) and (products.title like '%yoga mat%'))  (cost=2.57 rows=0.267) (actual time=0.0563..0.743 rows=24 loops=1)
        -> Index scan on products using PRIMARY  (cost=2.57 rows=24) (actual time=0.0113..0.468 rows=1556 loops=1)
```

### titleMatch

- products: fulltext on x_title, about 1 rows (Using where; Ft_hints: no_ranking; Using filesort)

```text
-> Limit: 24 row(s)  (cost=1.01 rows=1) (actual time=0.534..0.547 rows=24 loops=1)
    -> Sort row IDs: products.id, limit input to 24 row(s) per chunk  (cost=1.01 rows=1) (actual time=0.533..0.545 rows=24 loops=1)
        -> Filter: ((products.is_active = 1) and (match products.title against ('+yoga +mat' in boolean mode)))  (cost=1.01 rows=1) (actual time=0.0325..0.491 rows=205 loops=1)
            -> Full-text index search on products using x_title (title='+yoga +mat')  (cost=1.01 rows=1) (actual time=0.0309..0.469 rows=217 loops=1)
```
