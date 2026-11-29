// Rotas do sino de notificacoes e das inscricoes de push
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { getVapidPublicKey, notificationService } from '../services/notification.service';

const router = Router();

const subscribeSchema = z.object({
  kind: z.enum(['WEB', 'EXPO']),
  endpoint: z.string().min(10).max(2000),
  p256dh: z.string().max(500).nullable().optional(),
  auth: z.string().max(500).nullable().optional(),
});

const unsubscribeSchema = z.object({ endpoint: z.string().min(10).max(2000) });

const prefsSchema = z
  .object({
    LIST: z.boolean(),
    GAME: z.boolean(),
    VOTING: z.boolean(),
    PAYMENT: z.boolean(),
    ORGANIZER: z.boolean(),
  })
  .partial();

const wrap =
  (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

router.get(
  '/',
  authMiddleware,
  wrap(async (req, res) => {
    res.json(await notificationService.list(req.user!.userId));
  })
);

router.get(
  '/unread-count',
  authMiddleware,
  wrap(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ unread: await notificationService.unreadCount(req.user!.userId) });
  })
);

router.post(
  '/read',
  authMiddleware,
  wrap(async (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : undefined;
    await notificationService.markRead(req.user!.userId, id);
    res.json({ ok: true });
  })
);

router.get(
  '/preferences',
  authMiddleware,
  wrap(async (req, res) => {
    res.json(await notificationService.getPrefs(req.user!.userId));
  })
);

router.put(
  '/preferences',
  authMiddleware,
  validate(prefsSchema),
  wrap(async (req, res) => {
    res.json(await notificationService.setPrefs(req.user!.userId, req.body));
  })
);

router.get(
  '/push/config',
  authMiddleware,
  wrap(async (req, res) => {
    res.json({
      vapidPublicKey: getVapidPublicKey(),
      subscribed: await notificationService.hasSubscription(req.user!.userId),
    });
  })
);

router.post(
  '/push/subscribe',
  authMiddleware,
  validate(subscribeSchema),
  wrap(async (req, res) => {
    await notificationService.subscribe(req.user!.userId, req.body);
    res.status(201).json({ ok: true });
  })
);

router.post(
  '/push/unsubscribe',
  authMiddleware,
  validate(unsubscribeSchema),
  wrap(async (req, res) => {
    await notificationService.unsubscribe(req.user!.userId, req.body.endpoint);
    res.json({ ok: true });
  })
);

router.post(
  '/push/test',
  authMiddleware,
  wrap(async (req, res) => {
    await notificationService.notify([req.user!.userId], {
      type: 'TEST',
      title: 'Notificações ativadas',
      body: 'Pronto! Você vai receber os avisos das suas peladas aqui.',
    });
    res.json({ ok: true });
  })
);

export default router;
