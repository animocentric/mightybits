import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const msg = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input';
    return res.status(400).json({ error: { code: 'bad_request', message: msg, details: err.issues } });
  }
  if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: { code: 'conflict', message: 'A record with the same unique value already exists' } });
  if (err?.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: { code: 'conflict', message: 'This record is in use and cannot be deleted. Deactivate it instead.' } });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'bad_request', message: 'Invalid JSON body' } });
  if (err?.name === 'MulterError') return res.status(400).json({ error: { code: 'bad_request', message: err.message } });
  console.error(err);
  res.status(500).json({ error: { code: 'internal', message: 'Unexpected server error' } });
}
