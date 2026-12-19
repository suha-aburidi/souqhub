# Topic 01 · Query processing and performance diagnosis

**Question.** Which queries of the storefront and store dashboard are slow on the course schema, and why?

**Finding.** The slow ones read far more rows than they return. The worst reads 1,200,003 rows to
return one. The time goes into fetching and discarding rows, not into sorting or joining.

[RESULTS.md](RESULTS.md) has the times, row counts and full `EXPLAIN ANALYZE` plans.
[Topic 02](../indexing/README.md) fixes the problems found here.

## Run it

The experiment uses its own MySQL server on port 3307. It refuses port 3306 and any server without the
marker table that `lab.sh` creates, so it cannot touch the course database. In Ubuntu (WSL), with the
course kit's data already generated:

```bash
bash experiments/query-performance/lab.sh start ~/db102-capstone-kit
```

Then, after `npm ci` in `backend/`, from the repository root in Windows or WSL:

```bash
node experiments/query-performance/run.js
```

Add `--record` to replace RESULTS.md. Stop the server with `lab.sh stop`. Its data stays in
`/tmp/souqhub-perf`. The 8.8 million `events` rows are not loaded, because no query here reads them.

## Method

1. Run each query once to warm the buffer pool, so plans are compared and not disk speed.
2. Count rows with the `Handler_read` counters. They do not depend on how busy the computer is.
3. Take the median of nine timed runs.
4. Read the `EXPLAIN ANALYZE` plan from the innermost line outwards, comparing estimated and actual rows.

Queries are in [queries.js](queries.js). Store 1 is the largest store, with 144,062 of the 1.2 million orders.

## Diagnosis

| Query | ms | Rows read | Returned | Cause |
|---|---:|---:|---:|---|
| orderNumber | 315 | 1,200,003 | 1 | No index on `order_number`, so the whole table is scanned |
| bestSellers | 242 | 206,305 | 10 | Reads every order of the store to keep one month |
| storeRecent | 232 | 144,062 | 20 | Finds the store by index, then fetches and sorts all its orders |
| storePaid | 196 | 144,062 | 50 | Same, then filters status and date |
| storeRevenue | 183 | 144,062 | 1 | Same, then filters the date |
| customerOrders | 36.2 | 146,315 | 21 | The optimizer combined two indexes, see below |
| catalogueNewest | 9.5 | 12,045 | 25 | Scans and sorts the whole products table |

**Fetching rows is the cost, not the sort.** In `storeRecent` the index lookup takes most of the
time and the sort only the rest. A faster sort would not help. Fewer rows would.

**Tenant size decides.** The same query takes 232 ms for store 1 and 1.3 ms for store 200, which has 106
orders. Testing with a small store would hide the problem.

**The optimizer's estimate was off by two.** It expected 297,096 orders for store 1 and found 144,062. InnoDB
estimates from a sample of index pages. The plan was still the best one available.

### A surprising plan: customerOrders

Customer 1 has 768 orders and there is an index on `customer_id`. MySQL still read 146,315 rows. It
used `index_merge`: it read the customer's entries *and* all 144,062 entries of the store's index, then
intersected them. The estimated costs of the two plans were close, 176 against 194, and the wrong one won.

With `NO_INDEX_MERGE` the query reads 21 rows in 1.6 ms and returns the same result. In an earlier run,
rebuilding the store index was enough to flip the plan. Close costs make a plan unstable.

The real order history in `backend/services/orders.js` does **not** have this problem. It reaches the orders
through a join, where MySQL uses only the customer index. Its plan was checked separately.

### Rewrites without a new index

| Rewrite | Result |
|---|---|
| `OFFSET 100000` to a keyset condition | 240 to 209 ms. All orders of the store are still read. |
| `DATE(created_at)=...` to a date range | 178 to 179 ms. No change. |
| Switching off `index_merge` | 36.2 to 1.6 ms |

The first two are correct rewrites that cannot show their value yet, because no index holds the
date. Topic 02 repeats them with one.

## Used in the application

- The catalogue pages with a keyset cursor instead of `OFFSET`.
- Filtering by store or category uses small row sets and needs no change (1.6 to 3.9 ms).
- `LIKE '%...%'` is fast on 12,018 products (1.4 ms). Search uses Elasticsearch for ranking, typos and
  word forms, not because this query is slow.

## Limits

One connection, a warm cache, MySQL 8.0.46 in WSL. The project asks for 8.4, which was not tested. Times will
differ on another computer. The row counts should stay close.
