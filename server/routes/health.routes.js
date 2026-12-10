import { Router } from 'express';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    ok: true,
    status: 'ok',
    app: 'rentables',
    runtime: 'express-esm-js',
    timestamp: new Date().toISOString()
  });
});

export default router;
