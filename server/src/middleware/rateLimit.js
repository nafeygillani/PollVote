import { createHash } from 'node:crypto';
import { ApiError } from './errorHandler.js';

/**
 * Small fixed-window rate limiter kept in memory (one API instance on Render).
 * Signed-in requests are counted per account token, others per IP, so many
 * students behind one campus network don't share a single allowance.
 */
export default function rateLimit({ windowMs, max, name, methods }) {
  const hits = new Map(); // key -> { count, resetAt }

  // Drop expired windows now and then so the map doesn't grow forever
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs);
  sweep.unref();

  return function limiter(req, res, next) {
    if (!max || (methods && !methods.includes(req.method))) return next();

    const token = (req.get('authorization') || '').split(' ')[1];
    const who = token ? `t:${createHash('sha256').update(token).digest('hex').slice(0, 32)}` : `ip:${req.ip}`;
    const now = Date.now();
    let entry = hits.get(who);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(who, entry);
    }
    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);
    res.set(`RateLimit-${name}`, `limit=${max}, remaining=${remaining}, reset=${resetSeconds}`);

    if (entry.count > max) {
      res.set('Retry-After', String(resetSeconds));
      return next(new ApiError(429, 'Too many requests, please wait a moment and try again'));
    }
    next();
  };
}
