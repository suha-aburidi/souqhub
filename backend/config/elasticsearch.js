const { Client } = require('@elastic/elasticsearch');
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });

const { ELASTICSEARCH_URL, ELASTICSEARCH_API_KEY } = process.env;

// The client opens connections lazily. Creating it does not contact the server.
module.exports = new Client({
  node: ELASTICSEARCH_URL || 'http://127.0.0.1:9200',
  auth: ELASTICSEARCH_API_KEY ? { apiKey: ELASTICSEARCH_API_KEY } : undefined,
  requestTimeout: 5000,
  maxRetries: 1,
});
