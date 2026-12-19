# Topic 02 · Database indexing

**Question.** Which indexes fix the queries diagnosed in [Topic 01](../query-performance/README.md), and what do they cost?

**Finding.** Two indexes on `orders` fix nearly all of them. Recent orders of the largest store went from
230 to 0.89 ms and the order number lookup from 312 to 0.55 ms. Inserting orders became about 23% slower.
Four of the ten indexes tried are not worth keeping for these queries.

[RESULTS.md](RESULTS.md) has every measurement and plan.

## Run it

Use a freshly loaded [lab server](../query-performance/README.md#run-it). It takes about two minutes.

```bash
node experiments/indexing/run.js
```

It measures every query on the untouched tables first. Then it adds one index at a time, measures, removes it and checks that
the original indexes are back. It stops if an index ever changes a query's result.

## What each index showed

**Equality first, then the range or sort.** C `(store_id, created_at)` and D `(created_at, store_id)` hold the
same columns. For one month's revenue, C reads the 7,502 matching orders (180 to 13 ms). With D, MySQL
preferred the old store index and nothing improved. D helps `storeRecent` only because store 1 is so
large that its orders are never far from the end. For the small store MySQL ignored D.

**One index, many queries.** C improves nine queries, among them best sellers (242 to 55 ms).

**A rewrite needs its index.** With C in place:

| Same result, two ways | Rows read | ms |
|---|---:|---:|
| Page 5,001 with `OFFSET` | 100,020 | 155 |
| The same page with a keyset | 21 | 1.15 |
| One day with `DATE(created_at)` | 144,062 | 23.5 |
| The same day as a range | 236 | 0.67 |

A function around the column hides it from the index, so MySQL has to check every entry of the store.

**A longer index can replace less.** E `(store_id, status, created_at)` is good for paid orders (195 to 1.2 ms), but
C already reaches 1.3 ms. E cannot return all statuses in date order, so it does not help `storeRecent`.

**Covering index.** F adds `total` to C. Revenue is then answered from the index alone, 3.5 ms against 13.3 with C.
But its entries are ordered by `total` within the same second, so it no longer gives the `created_at, id`
order that `storeRecent` needs. It would be an addition to C, not a replacement.

**Low selectivity.** 95% of products are active. With H `(is_active)` MySQL used the index and the query became
twice as slow (9.6 to 20 ms), because it visited almost every row through the index. With the sort column added, G
`(is_active, created_at)`, it takes 1.7 ms and reads 49 rows.

**Indexes that were not used.** I `(category, is_active, price)` was ignored, because starting from the few JOD stores is
cheaper. Its time changed with the same plan and row count, which is noise. J (full text) read fewer rows than `LIKE` but was not
faster on 12,018 products.

**Foreign key indexes.** MySQL created `fk_orders_store` by itself and dropped it by itself when C could
serve the foreign key. It does this only for an index it created. After we put the index back by hand, MySQL kept it
next to the later ones, so the proposal drops it explicitly. C then cannot be dropped alone. The store index has to be put back in the same statement.

## Cost

| Indexes on `orders` | Insert 20,000 orders |
|---|---:|
| Original | 240 ms |
| C instead of the store index, plus A | 296 ms |
| All six added | 586 ms |

Every index has to be updated on every new order. Six more made inserts 2.4 times slower.
A takes 36.6 MB and C 30.6 MB.

## Recommendation

[proposed_indexes.sql](proposed_indexes.sql) has three indexes: C, A and G. B is not needed, because the real order
history query already reads only the customer's orders. E and F can wait until a query needs them.

**They are not applied.** The schema is shared, so the team decides. A is not `UNIQUE` on purpose: the course
schema makes no such promise, and [checkout](../../docs/ORDERS_API.md) creates random numbers.

## Limits

As in Topic 01: one connection, warm cache, MySQL 8.0.46. The insert test copies rows in batches of 20,000, so it shows the relative
cost of the indexes and not the speed of single checkouts.
