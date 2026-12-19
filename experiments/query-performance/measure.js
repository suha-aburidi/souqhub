// Shared by both experiments: connect to the lab server and measure a statement.
const { createHash } = require('node:crypto');
const mysql = require('../../backend/node_modules/mysql2/promise');

const RUNS = 9;

async function connect() {
  const port = Number(process.env.SOUQHUB_LAB_PORT || 3307);
  if (port === 3306) throw new Error('Refusing port 3306. Use the lab server from lab.sh.');
  const db = await mysql.createConnection({
    host: '127.0.0.1', port, user: 'lab', password: 'lab', database: 'shopdb', dateStrings: true,
    // Acceptable only here: loopback, and the account guards generated data.
    allowPublicKeyRetrieval: true,
  });
  // Only lab.sh creates this table. Without it, this is not a disposable server.
  await db.query('SELECT 1 FROM souqhub_lab.marker LIMIT 1');
  return db;
}

// Rows the storage engine handed to the server: steadier than one timing.
async function rowsRead(db) {
  const [rows] = await db.query("SHOW SESSION STATUS LIKE 'Handler_read%'");
  return rows.reduce((sum, row) => sum + Number(row.Value), 0);
}

async function measure(db, sql) {
  await db.query(sql); // warm the buffer pool, so plans are compared and not the disk
  // Reading the counters moves them too. Measure that and subtract it.
  const start = await rowsRead(db);
  const idle = await rowsRead(db);
  const [result] = await db.query(sql);
  const read = await rowsRead(db) - idle - (idle - start);
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const begin = process.hrtime.bigint();
    await db.query(sql);
    times.push(Number(process.hrtime.bigint() - begin) / 1e6);
  }
  times.sort((a, b) => a - b);
  const [[plan]] = await db.query('EXPLAIN ANALYZE ' + sql);
  const [access] = await db.query('EXPLAIN ' + sql);
  return {
    ms: times[RUNS >> 1], min: times[0], max: times.at(-1), read, returned: result.length,
    digest: createHash('sha256').update(JSON.stringify(result)).digest('hex'),
    plan: plan.EXPLAIN.trimEnd(),
    access: access.map(({ table, type, key, rows, Extra }) =>
      `${table}: ${type}${key ? ` on ${key}` : ''}, about ${rows} rows${Extra ? ` (${Extra})` : ''}`),
  };
}

const ms = value => value < 10 ? value.toFixed(2) : value < 100 ? value.toFixed(1) : Math.round(value).toLocaleString('en');
const count = value => value.toLocaleString('en');

async function environment(db) {
  const [[row]] = await db.query(`SELECT VERSION() AS version, @@innodb_buffer_pool_size DIV 1048576 AS pool,
    (SELECT COUNT(*) FROM orders) AS orders, (SELECT COUNT(*) FROM order_items) AS items,
    (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM customers) AS customers`);
  return `MySQL ${row.version}, buffer pool ${row.pool} MB. ${count(row.orders)} orders, ${count(row.items)} order items, ` +
    `${count(row.products)} products, ${count(row.customers)} customers (course kit, scale 0.2, seed 42).\n\n` +
    `Time is the median of ${RUNS} warm runs seen by the client, with the range in brackets. ` +
    'Rows read is the sum of the Handler_read counters for one execution.';
}

module.exports = { connect, measure, environment, ms, count };
