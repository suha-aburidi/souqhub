const { createClient } = require('redis');
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });

let connecting;

// Connect on first use so the rest of the API still starts when Redis is down.
function redis() {
  connecting ??= (async () => {
    const client = createClient({
      url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
      // Fail the request quickly instead of queueing commands while disconnected.
      disableOfflineQueue: true,
      socket: { connectTimeout: 2000, reconnectStrategy: retries => Math.min(retries * 100, 3000) },
    });
    let ready = false;
    client.on('ready', () => { ready = true; });
    client.on('error', err => {
      console.error('Redis:', err.code || err.message);
      if (!ready) client.destroy();
    });
    await client.connect();
    return client;
  })().catch(err => {
    connecting = undefined;
    throw err;
  });
  return connecting;
}

async function closeRedis() {
  if (!connecting) return;
  const client = await connecting;
  connecting = undefined;
  await client.close();
}

module.exports = { redis, closeRedis };
