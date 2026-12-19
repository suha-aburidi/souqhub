const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const jwt = require('jsonwebtoken');

const fields = 'CAST(id AS CHAR) AS id, first_name AS firstName, last_name AS lastName, email, role, status';
const claims = { issuer: 'souqhub', audience: 'souqhub-api' };
const options = { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };
const dummySalt = randomBytes(16);
let busy = 0;

function failure(status, code) {
  return Object.assign(new Error(code), { status, publicCode: code });
}

function secret() {
  const key = process.env.JWT_SECRET;
  if (!key || Buffer.byteLength(key) < 32) throw new Error('JWT configuration missing');
  return key;
}

// Bound memory consumption under concurrent password requests.
async function hash(password, salt) {
  if (busy >= 2) throw failure(503, 'AUTH_BUSY');
  busy++;
  try {
    return await derive(password, salt, 64, options);
  } finally {
    busy--;
  }
}

async function register({ firstName, lastName, email, password }) {
  const pool = require('../config/phase2-db');
  const salt = randomBytes(16);
  const digest = await hash(password, salt);
  const encoded = ['scrypt-v1', salt.toString('hex'), digest.toString('hex')].join('$');
  try {
    const [result] = await pool.execute(
      "INSERT INTO souqhub_auth.users (first_name,last_name,email,password_hash,role) VALUES (?,?,?,?,'customer')",
      [firstName, lastName, email, encoded]
    );
    return { id: String(result.insertId), firstName, lastName, email, role: 'customer', status: 'active' };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw failure(409, 'EMAIL_IN_USE');
    throw err;
  }
}

async function login({ email, password }) {
  const pool = require('../config/phase2-db');
  const [[row]] = await pool.execute(
    'SELECT ' + fields + ', password_hash FROM souqhub_auth.users WHERE email=?', [email]
  );
  const match = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(row?.password_hash);
  const actual = await hash(password, match ? Buffer.from(match[1], 'hex') : dummySalt);
  if (!match || !timingSafeEqual(actual, Buffer.from(match[2], 'hex'))) {
    throw failure(401, 'INVALID_CREDENTIALS');
  }
  const { password_hash, ...user } = row;
  if (user.status !== 'active') throw failure(403, 'ACCOUNT_DISABLED');
  const accessToken = jwt.sign({}, secret(), {
    ...claims, subject: user.id, algorithm: 'HS256', expiresIn: 900
  });
  return { user, accessToken, tokenType: 'Bearer', expiresIn: 900 };
}

async function current(header) {
  const token = /^Bearer ([^\s]+)$/i.exec(header);
  if (!token) throw failure(401, 'UNAUTHORIZED');
  const key = secret();
  let payload;
  try {
    payload = jwt.verify(token[1], key, { ...claims, algorithms: ['HS256'], maxAge: 900 });
  } catch {
    throw failure(401, 'UNAUTHORIZED');
  }
  if (typeof payload.sub !== 'string' || !/^[1-9]\d{0,19}$/.test(payload.sub) ||
      typeof payload.exp !== 'number') throw failure(401, 'UNAUTHORIZED');
  const pool = require('../config/phase2-db');
  const [[user]] = await pool.execute(
    'SELECT ' + fields + ' FROM souqhub_auth.users WHERE id=CAST(? AS UNSIGNED)', [payload.sub]
  );
  if (!user || user.id !== payload.sub) throw failure(401, 'UNAUTHORIZED');
  if (user.status !== 'active') throw failure(403, 'ACCOUNT_DISABLED');
  return user;
}

module.exports = { register, login, current, failure };
