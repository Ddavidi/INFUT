// src/controllers/pelada.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PeladaService } from '../services/pelada.service';

const peladaService = new PeladaService();

export class PeladaController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const organizerId = req.user!.userId;
      const pelada = await peladaService.create(organizerId, req.body);
      res.status(201).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const peladas = await peladaService.list(userId);
      res.status(200).json(peladas);
    } catch (error) {
      next(error);
    }
  }

  async explore(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const sport = req.query.sport ? String(req.query.sport) : undefined;
      const region = req.query.region ? String(req.query.region) : undefined;
      const search = req.query.search ? String(req.query.search) : undefined;
      const peladas = await peladaService.explore(userId, { sport, region, search });
      res.status(200).json(peladas);
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.getById(String(req.params.id), userId);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async getPublicByCode(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.getPublicByInviteCode(String(req.params.inviteCode));
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.update(String(req.params.id), userId, req.body);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await peladaService.delete(String(req.params.id), userId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async joinByCode(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.joinByCode(userId, req.body.inviteCode);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async rsvp(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.rsvp(String(req.params.id), userId, req.body);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async addGuest(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.addGuest(String(req.params.id), userId, req.body);
      res.status(201).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async removePlayer(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.removePlayer(
        String(req.params.id),
        userId,
        String(req.params.playerId)
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updatePlayerRole(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updatePlayerRole(
        String(req.params.id),
        userId,
        String(req.params.playerId),
        req.body.role
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async voteBallot(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await peladaService.voteBallot(String(req.params.id), req.user!.userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  async addVotingParticipant(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await peladaService.addVotingParticipant(String(req.params.id), req.user!.userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  async updatePlayerStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.updatePlayerStatus(
        String(req.params.id),
        req.user!.userId,
        String(req.params.playerId),
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updatePaymentStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updatePaymentStatus(
        String(req.params.id),
        userId,
        String(req.params.playerId),
        req.body.paymentStatus
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updateStats(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updateStats(
        String(req.params.id),
        userId,
        String(req.params.playerId),
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async voteLineup(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await peladaService.voteLineup(String(req.params.id), req.user!.userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  async voteMvp(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.voteMvp(
        String(req.params.id),
        userId,
        req.body.targetPlayerId
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async voteGoalkeeper(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.voteGoalkeeper(
        String(req.params.id),
        userId,
        req.body.targetPlayerId
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updateCheckin(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updateCheckin(
        String(req.params.id),
        userId,
        String(req.params.playerId),
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async recordMatch(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.recordMatch(
        String(req.params.id),
        userId,
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async drawTeams(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.drawTeams(
        String(req.params.id),
        userId,
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async setManualTeams(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.setManualTeams(
        String(req.params.id),
        userId,
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updateStatus(
        String(req.params.id),
        userId,
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async startNextCycle(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.startNextCycle(
        String(req.params.id),
        userId
      );
      res.status(201).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updateGameConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updateGameConfig(
        String(req.params.id),
        userId,
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async batchCheckin(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.batchCheckin(
        String(req.params.id),
        userId,
        req.body
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async updateVotingStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const pelada = await peladaService.updateVotingStatus(
        String(req.params.id),
        userId,
        req.body.votingStatus
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async getSyncVersion(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await peladaService.getSyncVersion(String(req.params.id));
      res.set('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async addLiveGoal(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.addLiveGoal(String(req.params.id), req.user!.userId, req.body);
      res.status(201).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async removeLiveGoal(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.removeLiveGoal(
        String(req.params.id),
        req.user!.userId,
        String(req.params.eventId)
      );
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async setLiveMatchup(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.setLiveMatchup(String(req.params.id), req.user!.userId, req.body);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async controlLiveTimer(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.controlLiveTimer(String(req.params.id), req.user!.userId, req.body);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async setTeamPhoto(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.setTeamPhoto(String(req.params.id), req.user!.userId, req.body);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async adjustTeams(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.adjustTeams(String(req.params.id), req.user!.userId, req.body);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }

  async getRanking(req: Request, res: Response, next: NextFunction) {
    try {
      const season = typeof req.query.season === 'string' ? req.query.season : undefined;
      const ranking = await peladaService.getRanking(String(req.params.id), req.user!.userId, season);
      res.status(200).json(ranking);
    } catch (error) {
      next(error);
    }
  }

  async getMonthlyCash(req: Request, res: Response, next: NextFunction) {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      res.status(200).json(await peladaService.getMonthlyCash(String(req.params.id), req.user!.userId, month));
    } catch (error) {
      next(error);
    }
  }

  async sendRsvpReminders(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await peladaService.sendRsvpReminders(String(req.params.id), req.user!.userId));
    } catch (error) {
      next(error);
    }
  }

  async resetRsvps(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await peladaService.resetRsvps(String(req.params.id), req.user!.userId));
    } catch (error) {
      next(error);
    }
  }

  async addExpense(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(201).json(await peladaService.addExpense(String(req.params.id), req.user!.userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  async deleteExpense(req: Request, res: Response, next: NextFunction) {
    try {
      res
        .status(200)
        .json(await peladaService.deleteExpense(String(req.params.id), req.user!.userId, String(req.params.expenseId)));
    } catch (error) {
      next(error);
    }
  }

  async sendPaymentReminders(req: Request, res: Response, next: NextFunction) {
    try {
      res.status(200).json(await peladaService.sendPaymentReminders(String(req.params.id), req.user!.userId));
    } catch (error) {
      next(error);
    }
  }

  async setSkillRating(req: Request, res: Response, next: NextFunction) {
    try {
      res
        .status(200)
        .json(
          await peladaService.setSkillRating(String(req.params.id), req.user!.userId, req.body.playerKey, req.body.rating)
        );
    } catch (error) {
      next(error);
    }
  }

  async undoLastMatch(req: Request, res: Response, next: NextFunction) {
    try {
      const pelada = await peladaService.undoLastMatch(String(req.params.id), req.user!.userId);
      res.status(200).json(pelada);
    } catch (error) {
      next(error);
    }
  }
}
