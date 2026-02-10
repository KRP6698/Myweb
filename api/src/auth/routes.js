
import express from 'express';
import crypto from 'crypto';
import { query } from '../db.js';
import { hashPassword, verifyPassword } from './hash.js';
import { issueAccessToken, issueRefreshToken } from './middleware.js';

const router = express.Router();

function cookieOpts(maxAgeSeconds){
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: maxAgeSeconds * 1000,
    path: '/'
  };
}
function setAuthCookies(res, access, refresh){
  res.cookie('access_token', access, cookieOpts(15 * 60));
  res.cookie('refresh_token', refresh, cookieOpts(7 * 24 * 60 * 60));
}
function clearAuthCookies(res){
  res.clearCookie('access_token'); res.clearCookie('refresh_token');
}

router.post('/register', async (req, res) => {
  const { email, username, password, display_name } = req.body;
  if(!email || !username || !password) return res.status(400).json({ error: 'missing_fields' });
  const exists = await query('SELECT 1 FROM users WHERE email=$1 OR username=$2', [email, username]);
  if(exists.rowCount) return res.status(409).json({ error: 'email_or_username_taken' });
  const pwdHash = await hashPassword(password);
  const { rows } = await query(
    `INSERT INTO users (email, username, password_hash, display_name)
     VALUES ($1,$2,$3,$4) RETURNING id, username, role`, [email, username, pwdHash, display_name || null]
  );
  const user = rows[0];
  const access = issueAccessToken(user);
  const refresh = issueRefreshToken();
  const refreshHash = crypto.createHash('sha256').update(refresh).digest('hex');
  await query(`INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
               VALUES ($1,$2,NOW() + INTERVAL '7 days')`, [user.id, refreshHash]);
  setAuthCookies(res, access, refresh);
  return res.json({ id: user.id, username: user.username, role: user.role });
});

router.post('/login', async (req, res) => {
  const { emailOrUsername, password } = req.body;
  if(!emailOrUsername || !password) return res.status(400).json({ error: 'missing_fields' });
  const { rows } = await query(
    `SELECT id, username, role, password_hash FROM users
     WHERE email=$1 OR username=$1 LIMIT 1`, [emailOrUsername]
  );
  if(!rows.length) return res.status(401).json({ error: 'invalid_credentials' });
  const ok = await verifyPassword(password, rows[0].password_hash);
  if(!ok) return res.status(401).json({ error: 'invalid_credentials' });
  await query('UPDATE users SET last_login_at=NOW() WHERE id=$1', [rows[0].id]);
  const access = issueAccessToken(rows[0]);
  const refresh = issueRefreshToken();
  const refreshHash = crypto.createHash('sha256').update(refresh).digest('hex');
  await query(`INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
               VALUES ($1,$2,NOW() + INTERVAL '7 days')`, [rows[0].id, refreshHash]);
  setAuthCookies(res, access, refresh);
  return res.json({ id: rows[0].id, username: rows[0].username, role: rows[0].role });
});

router.post('/logout', async (req, res) => {
  const refresh = req.cookies['refresh_token'];
  if(refresh){
    const hash = crypto.createHash('sha256').update(refresh).digest('hex');
    await query('UPDATE refresh_tokens SET revoked_at=NOW() WHERE token_hash=$1', [hash]);
  }
  clearAuthCookies(res);
  return res.json({ ok: true });
});

router.post('/refresh', async (req, res) => {
  const refresh = req.cookies['refresh_token'];
  if(!refresh) return res.status(401).json({ error: 'no_refresh' });
  const hash = crypto.createHash('sha256').update(refresh).digest('hex');
  const { rows } = await query(
    `SELECT rt.user_id, u.username, u.role, rt.expires_at, rt.revoked_at
     FROM refresh_tokens rt JOIN users u ON u.id=rt.user_id
     WHERE rt.token_hash=$1`, [hash]
  );
  if(!rows.length) return res.status(401).json({ error: 'invalid_refresh' });
  const rt = rows[0];
  if(rt.revoked_at || new Date(rt.expires_at) < new Date()) return res.status(401).json({ error: 'expired' });
  const access = issueAccessToken({ id: rt.user_id, role: rt.role });
  res.cookie('access_token', access, cookieOpts(15 * 60));
  return res.json({ ok: true });
});

export default router;
