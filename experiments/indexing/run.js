// Topic 02: add one index at a time, measure the queries it should help, remove it.
//   node experiments/indexing/run.js [--record]
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { connect, measure, environment, ms, count } = require('../query-performance/measure');
const q = require('../query-performance/queries');

// MySQL drops the index it made for a foreign key once another index can serve
// that key, so those must be put back before the experimental index can go.
const fk = { fk_orders_store: 'store_id', fk_orders_customer: 'customer_id' };

// Cases that make MySQL drop a foreign key index run as late as possible. The
// index that replaces it is freshly built, and that alone can change a plan.
const cases = [
  { name: 'A. Order number', table: 'orders', index: 'x_number', columns: 'order_number', queries: ['orderNumber'] },
  { name: 'B. Customer and store', table: 'orders', index: 'x_customer_store', columns: 'customer_id, store_id',
    queries: ['customerOrders'] },
  { name: 'C. Store and date', table: 'orders', index: 'x_store_created', columns: 'store_id, created_at',
    queries: ['storeRecent', 'smallStoreRecent', 'storeRevenue', 'storePaid', 'storePageOffset', 'storePageKeyset',
      'dayRange', 'dayFunction', 'bestSellers'] },
  { name: 'D. Same columns, date first', table: 'orders', index: 'x_created_store', columns: 'created_at, store_id',
    queries: ['storeRecent', 'smallStoreRecent', 'storeRevenue', 'dayRange'] },
  { name: 'E. Store, status and date', table: 'orders', index: 'x_store_status_created', columns: 'store_id, status, created_at',
    queries: ['storePaid', 'storeRecent'] },
  { name: 'F. Covering index for revenue', table: 'orders', index: 'x_store_created_total', columns: 'store_id, created_at, total',
    queries: ['storeRevenue', 'storeRecent'] },
  { name: 'G. Newest active products', table: 'products', index: 'x_active_created', columns: 'is_active, created_at',
    queries: ['catalogueNewest', 'catalogueStore'] },
  { name: 'H. Flag column alone', table: 'products', index: 'x_active', columns: 'is_active', queries: ['catalogueNewest'] },
  { name: 'I. Category and price', table: 'products', index: 'x_category_price', columns: 'category, is_active, price',
    queries: ['cataloguePrice'] },
  { name: 'J. Full text on title', table: 'products', index: 'x_title', columns: 'title', kind: 'FULLTEXT',
    queries: ['titleLike'], extra: { titleMatch: `SELECT id, title FROM products
WHERE is_active=1 AND MATCH(title) AGAINST('+yoga +mat' IN BOOLEAN MODE)
ORDER BY id LIMIT 24` } },
];

async function indexes(db, table) {
  const [rows] = await db.query('SHOW INDEX FROM ' + table);
  const found = {};
  for (const row of rows) (found[row.Key_name] ??= []).push(row.Column_name);
  return found;
}

async function sizeMb(db, table, index) {
  await db.query('ANALYZE TABLE ' + table);
  const [[row]] = await db.query(`SELECT stat_value*@@innodb_page_size/1048576 AS mb FROM mysql.innodb_index_stats
    WHERE database_name='shopdb' AND table_name=? AND index_name=? AND stat_name='size'`, [table, index]);
  return row ? Number(row.mb) : null;
}

async function removeIndex(db, table, index, original) {
  const now = await indexes(db, table);
  const restore = Object.keys(original).filter(name => !now[name]);
  const add = restore.map(name => {
    if (!fk[name]) throw new Error('Unexpected missing index ' + name);
    return `ADD INDEX ${name} (${fk[name]}), `;
  });
  await db.query(`ALTER TABLE ${table} ${add.join('')}DROP INDEX ${index}`);
  await db.query('ANALYZE TABLE ' + table);
  if (JSON.stringify(Object.entries(await indexes(db, table)).sort()) !== JSON.stringify(Object.entries(original).sort())) {
    throw new Error('Original indexes were not restored on ' + table);
  }
  return restore;
}

// What the indexes cost on every new order, on a copy of the table.
async function writeCost(db) {
  const sets = {
    'primary key and the 2 foreign key indexes': [],
    'recommended: C instead of the store index, plus A': ['ADD INDEX c (store_id, created_at)',
      'DROP INDEX fk_orders_store', 'ADD INDEX a (order_number)'],
    'with A to F all added': ['ADD INDEX a (order_number)', 'ADD INDEX b (customer_id, store_id)', 'ADD INDEX c (store_id, created_at)',
      'ADD INDEX d (created_at, store_id)', 'ADD INDEX e (store_id, status, created_at)', 'ADD INDEX f (store_id, created_at, total)'],
  };
  const rows = [];
  for (const [label, changes] of Object.entries(sets)) {
    await db.query('DROP TABLE IF EXISTS souqhub_lab.orders_copy');
    await db.query('CREATE TABLE souqhub_lab.orders_copy LIKE shopdb.orders');
    if (changes.length) await db.query('ALTER TABLE souqhub_lab.orders_copy ' + changes.join(', '));
    await db.query('INSERT INTO souqhub_lab.orders_copy SELECT * FROM shopdb.orders WHERE id<=300000');
    const times = [];
    for (let run = 0; run < 5; run++) {
      const start = process.hrtime.bigint();
      await db.query(`INSERT INTO souqhub_lab.orders_copy SELECT * FROM shopdb.orders
        WHERE id>${300000 + run * 20000} AND id<=${320000 + run * 20000}`);
      times.push(Number(process.hrtime.bigint() - start) / 1e6);
    }
    times.sort((a, b) => a - b);
    rows.push({ label, ms: times[2], min: times[0], max: times[4] });
  }
  await db.query('DROP TABLE souqhub_lab.orders_copy');
  return rows;
}

(async () => {
  const db = await connect();
  try {
    const summary = ['| Index | Query | Before ms | After ms | Rows read before | Rows read after | Speed-up |', '|---|---|---:|---:|---:|---:|---:|'];
    const costs = ['| Index | Definition | Build s | Size MB | Dropped by MySQL |', '|---|---|---:|---:|---|'];
    const details = [];
    // All measurements without extra indexes come first, before any index is touched.
    const baseline = {};
    for (const name of new Set(cases.flatMap(c => c.queries))) baseline[name] = await measure(db, q[name]);
    for (const c of cases) {
      const original = await indexes(db, c.table);
      const started = Date.now();
      await db.query(`CREATE ${c.kind || ''} INDEX ${c.index} ON ${c.table} (${c.columns})`);
      const build = (Date.now() - started) / 1000;
      try {
        const mb = await sizeMb(db, c.table, c.index);
        const gone = Object.keys(original);
        const left = await indexes(db, c.table);
        costs.push(`| ${c.name} | \`${c.kind ? c.kind + ' ' : ''}${c.table} (${c.columns})\` | ${build.toFixed(1)} | ${mb === null ? 'n/a' : mb.toFixed(1)} | ${gone.filter(n => !left[n]).join(', ') || 'none'} |`);
        details.push('', `## ${c.name}`);
        for (const name of [...c.queries, ...Object.keys(c.extra || {})]) {
          const after = await measure(db, q[name] || c.extra[name]);
          const before = baseline[name] || baseline[c.queries[0]];
          // An index may change the speed of a query but never its answer.
          if (after.digest !== before.digest) throw new Error(`${c.name}: ${name} returned different rows`);
          const ratio = before.ms / after.ms;
          summary.push(`| ${c.name} | ${name} | ${ms(before.ms)} | ${ms(after.ms)} | ${count(before.read)} | ${count(after.read)} | ${ratio >= 10 ? count(Math.round(ratio)) : ratio.toFixed(1)}x |`);
          details.push('', `### ${name}`, '', ...after.access.map(a => `- ${a}`), '', '```text', after.plan, '```');
        }
      } finally {
        await removeIndex(db, c.table, c.index, original);
      }
    }
    const write = ['| Indexes on the copy | Insert 20,000 orders, ms |', '|---|---:|',
      ...(await writeCost(db)).map(r => `| ${r.label} | ${ms(r.ms)} (${ms(r.min)} to ${ms(r.max)}) |`)];
    const text = ['# Topic 02 measured results', '', await environment(db), '',
      'Use a freshly loaded server. All times before come from the untouched tables. Every case then adds one index and removes it again. Queries are in [queries.js](../query-performance/queries.js), plans before the change in [Topic 01](../query-performance/RESULTS.md).', '',
      '## Effect on reads', '', ...summary, '', '## Cost of each index', '', ...costs, '', '## Effect on writes', '',
      'Median of 5 batches, with the range in brackets.', '', ...write];
    console.log(text.join('\n'));
    if (process.argv.includes('--record')) {
      writeFileSync(join(__dirname, 'RESULTS.md'), [...text, '', '# Plans with the index', ...details].join('\n') + '\n');
    }
  } finally {
    await db.end();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
