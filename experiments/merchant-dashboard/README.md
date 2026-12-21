# Merchant dashboard latency

Bana · Group 12 · SouqHub

In a local Chrome run the median time from clicking Merchant on the home page to the first animation frame after the chart and four metric values were present fell from **24.967 s to 1.635 s**. The reduction was 93.45%. All five final warm navigations finished below two seconds. This small sample does not establish the full-scale target or tail latency.

| Variant | Warm navigation times (ms) | Median (ms) | Merchant requests |
| --- | --- | ---: | ---: |
| [Original](baseline.json) | 25125, 23711, 24967 | 24967 | 9 |
| [Summary and first covering index](intermediate.json) | 2564, 2564, 2367, 1972, 2288 | 2367 | 2 |
| [Daily covering index](optimized.json) | 1765, 1757, 1603, 1635, 1463 | 1635 | 2 |

## Scope and checks

The isolated MySQL 8.0.46 instance contained two tenants and four stores copied from the course lab, plus local test changes. Store 1 of tenant 1 had 144,061 orders in ILS. Every measured navigation displayed ILS 20,495,085.98 sales, 144,061 orders, 475 active products and 38 low-stock alerts. The last value counts active products with five units or fewer, including zero. These checks cover the four totals. They do not prove every historical daily value. The course target concerns roughly 50 million rows and requires a separate rerun.

The old path fetched stores, store details, six pages of products and the full sales report. The sales request alone took 22,873–23,943 ms. The dashboard now uses the authorized store list plus GET /api/merchant/dashboard. A consistent snapshot returns daily totals, active and low counts and at most six alerts. Best sellers still use the full report. The initial product catalogue loads only on Products or Inventory. No dashboard response cache was used.

The first index ordered the keys by tenant_id, store_id, currency, created_at, status and total. The final index orders matching entries by DATE(created_at) before the other covered columns. The [captured plan](plan.txt) shows a covering lookup over 144,061 rows and a group aggregate producing 742 days. MySQL materialized and sorted the 742 results. The instrumented SQL took about 1,187 ms in that run. This is separate from browser timing. The index adds storage and write work. The earlier experimental index was removed. Changes were measured together, so the entire improvement cannot be attributed to indexing alone.

## Repeat the final run

1. Use an isolated copy of the course schema, with the application and authentication configured per the project README. Check SHOW INDEX FROM shopdb.orders. Apply [index.sql](index.sql) only if absent on the disposable copy. Run [plan.sql](plan.sql) there. No schema changes are required for correctness.
2. Use a local merchant whose first authorized store is the target store. Sign in and let the dashboard load once. Use the same browser, viewport and server for all runs.
3. In Chrome DevTools record a Performance trace from the home page. Click Merchant. Measure from the click until the first frame with the chart and all four metric values. In Network, filter by /api/merchant/ to check the number and duration of calls. Request times can overlap.
4. Return home and repeat five times. Verify store, currency and totals each time, then sort the durations to obtain the median. The captured runs used headless Chrome at 1440 by 940 on the Vite development server. The original and intermediate versions were local working copies. The raw timings exclude login, server startup and cold page load. Repeat on full data under realistic load before making a full-scale claim.
