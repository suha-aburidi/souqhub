// Rebuild the Elasticsearch product index from MySQL: npm run search:reindex
const { reindexAll, ALIAS } = require('../services/search.service');

(async () => {
  const started = Date.now();
  const { index, indexed } = await reindexAll();
  console.log(`Indexed ${indexed} active products into ${index} (alias ${ALIAS}) in ${Date.now() - started} ms`);
})().catch(err => {
  console.error('Reindex failed:', err.message);
  process.exitCode = 1;
}).finally(() => require('../config/phase2-db').end());
