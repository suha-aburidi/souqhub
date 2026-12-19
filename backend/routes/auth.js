const express = require('express');
const auth = require('../services/auth');
const router = express.Router();

function input(body, registration) {
  const invalid = () => { throw auth.failure(400, 'INVALID_INPUT'); };
  const keys = registration ? ['email', 'password', 'firstName', 'lastName'] : ['email', 'password'];
  if (!body || Object.keys(body).length !== keys.length ||
      keys.some(k => typeof body[k] !== 'string')) invalid();

  const email = body.email.trim().toLowerCase();
  const password = body.password;
  if (email.length > 190 || email.split('@')[0].length > 64 ||
      !/^[a-z0-9_+%'=-]+(?:\.[a-z0-9_+%'=-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(email) ||
      !password.trim() || !password.isWellFormed() || Buffer.byteLength(password) > 512) invalid();
  if (!registration) return { email, password };
  const firstName = body.firstName.trim();
  const lastName = body.lastName.trim();
  if ([...password].length < 12 || [firstName, lastName].some(name =>
    !name || !name.isWellFormed() || [...name].length > 100 || /[\x00-\x1f\x7f]/.test(name))) invalid();
  return { email, password, firstName, lastName };
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.use(express.json({ limit: '8kb' }));

router.post('/register', async (req, res) => {
  const user = await auth.register(input(req.body, true));
  res.status(201).json({ user });
});
router.post('/login', async (req, res) => {
  res.json(await auth.login(input(req.body, false)));
});
router.get('/me', async (req, res) => {
  res.json({ user: await auth.current(req.get('authorization')) });
});
router.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
router.use((err, req, res, next) => {
  if (err.status === 401 && req.path === '/me') res.set('WWW-Authenticate', 'Bearer');
  if (err.publicCode) return res.status(err.status).json({ error: { code: err.publicCode } });
  if (err.status === 413) return res.status(413).json({ error: { code: 'BODY_TOO_LARGE' } });
  if (err.status >= 400 && err.status < 500) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
  }
  res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
});

module.exports = router;
