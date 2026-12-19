import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, type ZodType } from 'zod';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  return schema.parse(value);
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, 'Route not found'));
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Validation failed', details: error.issues });
  } else if (error instanceof ApiError) {
    res.status(error.status).json(error.code ? { error: error.message, code: error.code } : { error: error.message });
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') res.status(409).json({ error: 'Email already exists' });
    else if (error.code === 'P2025' || error.code === 'P2003') res.status(404).json({ error: 'Related record not found' });
    else { console.error(error); res.status(500).json({ error: 'Internal server error' }); }
  } else if (error?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON' });
  } else if (error?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body too large' });
  } else {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
