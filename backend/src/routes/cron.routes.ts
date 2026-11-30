// Tarefas agendadas (Vercel Cron). A Vercel chama com "Authorization: Bearer <CRON_SECRET>".
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { notificationService } from '../services/notification.service';
import { PeladaService } from '../services/pelada.service';

const peladaService = new PeladaService();

const router = Router();

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.headers.authorization === `Bearer ${secret}`;
}

/** Inicio e fim do dia de hoje no horario de Brasilia (UTC-3) */
function todayRangeBrasilia(now = new Date()) {
  const offsetMs = 3 * 60 * 60 * 1000;
  const local = new Date(now.getTime() - offsetMs);
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + offsetMs);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

function hhmmBrasilia(date: Date) {
  const local = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * Lembrete diario:
 * - quem confirmou numa pelada de hoje recebe "Hoje tem pelada";
 * - quem ja jogou alguma edicao da serie e ainda nao respondeu a de hoje recebe "Faltam N vagas".
 */
router.get('/daily', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!authorized(req)) {
      res.status(401).json({ error: 'Nao autorizado' });
      return;
    }
    const { start, end } = todayRangeBrasilia();
    const peladas = await prisma.pelada.findMany({
      where: { status: 'OPEN', dateTime: { gte: start, lt: end } },
      include: { players: { select: { userId: true, status: true, isGoalkeeper: true } } },
    });

    let sent = 0;
    for (const p of peladas) {
      const time = hhmmBrasilia(p.dateTime);
      const confirmed = p.players.filter((pl) => pl.status === 'CONFIRMED' && pl.userId);
      for (const pl of confirmed) {
        if (await notificationService.alreadySentToday(pl.userId!, 'GAME_TODAY', p.id)) continue;
        await notificationService.notify([pl.userId], {
          type: 'GAME_TODAY',
          title: `Hoje tem ${p.title}`,
          body: `${time} · ${p.location}. Não esquece o Pix!`,
          peladaId: p.id,
        });
        sent++;
      }

      const lineConfirmed = p.players.filter((pl) => pl.status === 'CONFIRMED' && !pl.isGoalkeeper).length;
      const spots = p.maxPlayers ? Math.max(0, p.maxPlayers - lineConfirmed) : null;
      if (spots === null || spots === 0) continue;

      const seriesId = p.seriesId || p.id;
      // quem ainda esta como "nao respondeu" tambem recebe o aviso de vaga
      const answered = new Set(
        p.players.filter((pl: any) => pl.status !== 'INVITED').map((pl) => pl.userId).filter(Boolean) as string[]
      );
      const past = await prisma.peladaPlayer.findMany({
        where: { pelada: { OR: [{ id: seriesId }, { seriesId }] }, userId: { not: null } },
        select: { userId: true },
        distinct: ['userId'],
      });
      for (const m of past) {
        if (!m.userId || answered.has(m.userId)) continue;
        if (await notificationService.alreadySentToday(m.userId, 'SPOT_OPENED', p.id)) continue;
        await notificationService.notify([m.userId], {
          type: 'SPOT_OPENED',
          title: `${p.title} é hoje às ${time}`,
          body: `Faltam ${spots} ${spots === 1 ? 'vaga' : 'vagas'} na linha. Você vai?`,
          peladaId: p.id,
        });
        sent++;
      }
    }

    const automations = await peladaService.runDailyAutomations();
    res.json({ ok: true, peladas: peladas.length, sent, automations });
  } catch (error) {
    next(error);
  }
});

export default router;
