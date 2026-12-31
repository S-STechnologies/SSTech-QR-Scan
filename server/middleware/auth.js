import { db } from '../db.js';
import { verifyAuthToken } from '../utils/crypto.js';

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

export function requireAdmin(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const payload = verifyAuthToken(token);
  if (!payload || !payload.sub) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const user = db
    .prepare('SELECT id, username, name, role, is_active FROM users WHERE id = ?')
    .get(payload.sub);
  if (!user || !user.is_active || user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  req.user = user;
  next();
}

