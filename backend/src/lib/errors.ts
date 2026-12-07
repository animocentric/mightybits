export class AppError extends Error {
  constructor(public status: number, message: string, public code = 'error', public details?: unknown) {
    super(message);
  }
}
export const badRequest = (msg: string, details?: unknown) => new AppError(400, msg, 'bad_request', details);
export const unauthorized = (msg = 'Authentication required') => new AppError(401, msg, 'unauthorized');
export const forbidden = (msg = 'You do not have permission to do this') => new AppError(403, msg, 'forbidden');
export const notFound = (what = 'Resource') => new AppError(404, `${what} not found`, 'not_found');
export const conflict = (msg: string, details?: unknown) => new AppError(409, msg, 'conflict', details);
export const unprocessable = (msg: string, details?: unknown) => new AppError(422, msg, 'unprocessable', details);
