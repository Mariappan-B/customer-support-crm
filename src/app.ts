import express from 'express';
import { api } from './routes';
import { errorHandler, notFound } from './errors';
import { isAllowedOrigin } from './auth/config';
import { attachAuth, originGuard } from './auth/middleware';

export const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin;
  const originAllowed = Boolean(origin && isAllowedOrigin(origin, req));
  if (origin && originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    res.status(origin && !originAllowed ? 403 : 204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(originGuard);
app.use('/api', attachAuth, api);
app.use(notFound);
app.use(errorHandler);
