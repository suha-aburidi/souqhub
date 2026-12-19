const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true });

// Pin the key copied directly from the local WSL server. Fail if it is missing.
module.exports = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  serverPublicKey: readFileSync(
    process.env.PHASE2_MYSQL_PUBLIC_KEY_FILE || join(__dirname, '../.env.mysql-public.pem'),
    'utf8'
  ),
  allowPublicKeyRetrieval: false,
});
