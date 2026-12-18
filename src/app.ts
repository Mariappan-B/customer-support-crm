import express from 'express';
import { api } from './routes';
import { errorHandler, notFound } from './errors';

export const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/api', api);
app.use(notFound);
app.use(errorHandler);
