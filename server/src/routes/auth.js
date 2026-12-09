import { Router } from 'express';
import requireDB from '../middleware/requireDB.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';

const router = Router();

router.use(requireDB, requireAuth);

// GET /api/auth/me – the signed-in user's profile
router.get('/me', (req, res) => {
  res.json({ data: req.user });
});

// PATCH /api/auth/me – update name / department
router.patch('/me', async (req, res, next) => {
  try {
    const { name, department } = req.body || {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) throw new ApiError(400, 'Name cannot be empty');
      req.user.name = name;
    }
    if (department !== undefined) req.user.department = department;
    await req.user.save();
    res.json({ data: req.user });
  } catch (err) {
    next(err);
  }
});

export default router;
