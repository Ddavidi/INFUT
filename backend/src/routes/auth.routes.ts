// src/routes/auth.routes.ts
import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { validate } from '../middlewares/validate.middleware';
import { registerSchema, loginSchema } from '../schemas/auth.schema';
import { authAllowUnverified } from '../middlewares/auth.middleware';
import { AuthService } from '../services/auth.service';
import { z } from 'zod';

const authService = new AuthService();
const verifySchema = z.object({ code: z.string().regex(/^\s*\d{6}\s*$/, 'Digite os 6 números do código') });

const router = Router();
const authController = new AuthController();

router.post('/register', validate(registerSchema), (req, res, next) => authController.register(req, res, next));
router.post('/login', validate(loginSchema), (req, res, next) => authController.login(req, res, next));

// Confirmacao de e-mail (aceita o token de quem ainda nao confirmou)
router.post('/verify-email', authAllowUnverified, validate(verifySchema), async (req, res, next) => {
  try {
    res.json(await authService.verifyEmail(req.user!.userId, req.body.code));
  } catch (error) {
    next(error);
  }
});

const forgotSchema = z.object({ email: z.string().email('E-mail inválido') });
const resetSchema = z.object({
  email: z.string().email('E-mail inválido'),
  code: z.string().regex(/^\s*\d{6}\s*$/, 'Digite os 6 números do código'),
  newPassword: z.string().min(6, 'A senha precisa ter pelo menos 6 caracteres'),
});

router.post('/forgot-password', validate(forgotSchema), async (req, res, next) => {
  try {
    res.json(await authService.forgotPassword(req.body.email));
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', validate(resetSchema), async (req, res, next) => {
  try {
    res.json(await authService.resetPassword(req.body.email, req.body.code, req.body.newPassword));
  } catch (error) {
    next(error);
  }
});

router.post('/resend-code', authAllowUnverified, async (req, res, next) => {
  try {
    res.json(await authService.sendVerificationCode(req.user!.userId));
  } catch (error) {
    next(error);
  }
});

export default router;
