import { isDBConnected } from '../config/db.js';
import { ApiError } from './errorHandler.js';

export default function requireDB(req, res, next) {
  if (!isDBConnected()) return next(new ApiError(503, 'Database is not connected'));
  next();
}
