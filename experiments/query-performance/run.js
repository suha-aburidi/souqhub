// Topic 01: measure the queries on the original schema. Changes nothing.
//   node experiments/query-performance/run.js [--record]
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { connect, measure, environment, ms, count } = require('./measure');
const queries = require('./queries');

(async () => {
  const db = await connect();
  try {
    const results = {};
    for (const [name, sql] of Object.entries(queries)) results[name] = await measure(db, sql);
    // A rewrite counts only if it returns the same rows.
    for (const [a, b] of [['storePageOffset', 'storePageKeyset'], ['dayFunction', 'dayRange'], ['customerOrders', 'customerOrdersHint']]) {
      if (results[a].digest !== results[b].digest) throw new Error(`${a} and ${b} returned different rows`);
    }

    const lines = ['# Topic 01 measured results', '', await environment(db), '',
      '| Query | Time ms | Rows read | Rows returned |', '|---|---:|---:|---:|'];
    for (const [name, r] of Object.entries(results)) {
      lines.push(`| ${name} | ${ms(r.ms)} (${ms(r.min)} to ${ms(r.max)}) | ${count(r.read)} | ${r.returned} |`);
    }
    console.log(lines.join('\n'));
    for (const [name, r] of Object.entries(results)) {
      lines.push('', `## ${name}`, '', '```sql', queries[name], '```', '', ...r.access.map(a => `- ${a}`), '', '```text', r.plan, '```');
    }
    if (process.argv.includes('--record')) writeFileSync(join(__dirname, 'RESULTS.md'), lines.join('\n') + '\n');
  } finally {
    await db.end();
  }
})().catch(err => { console.error(err.message); process.exitCode = 1; });
