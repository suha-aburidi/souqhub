const { setTimeout: sleep } = require('node:timers/promises');
const { failure } = require('./auth');

async function transaction(work) {
  const pool = require('../config/phase2-db');
  for (let attempt = 1; attempt <= 3; attempt++) {
    const db = await pool.getConnection();
    let reusable = true;
    let committing = false;
    try {
      await db.beginTransaction();
      const result = await work(db);
      committing = true;
      await db.commit();
      return result;
    } catch (err) {
      // A lost COMMIT acknowledgement cannot establish whether the write happened.
      if (committing) {
        reusable = false;
        throw failure(503, 'CHECKOUT_UNCONFIRMED');
      }
      try {
        await db.rollback();
      } catch {
        reusable = false;
        throw failure(503, 'CHECKOUT_UNCONFIRMED');
      }
      if (![1205, 1213].includes(err.errno) && !err.retryCheckout) throw err;
      if (attempt === 3) throw failure(503, 'CHECKOUT_BUSY');
    } finally {
      if (reusable) db.release();
      else db.destroy();
    }
    await sleep(25 * attempt + Math.random() * 30);
  }
}

module.exports = { transaction };
