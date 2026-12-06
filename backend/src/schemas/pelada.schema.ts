// src/schemas/pelada.schema.ts
import { z } from 'zod';

export const createPeladaSchema = z.object({
  title: z.string().min(3, 'Titulo deve ter pelo menos 3 caracteres'),
  sport: z.string().min(1, 'Esporte e obrigatorio'),
  dateTime: z.string().datetime({ message: 'Data/hora invalida (use formato ISO 8601)' }),
  location: z.string().min(1, 'Local e obrigatorio'),
  locationAddress: z.string().optional().nullable(),
  price: z.number().min(0).max(100000).optional().nullable(),
  priceGoalkeeper: z.number().min(0).max(100000).optional().nullable(),
  priceMonthly: z.number().min(0).max(100000).optional().nullable(),
  isRecurring: z.boolean().optional().default(false),
  recurrenceDay: z.string().optional().nullable(),
  recurrenceDays: z.string().optional().nullable(),
  maxPlayers: z.number().int().min(2).optional().nullable(),
  isPublic: z.boolean().optional().default(true),
  pixKey: z.string().optional().nullable(),
  goalkeepersExempt: z.boolean().optional().default(true),
  playersPerTeam: z.number().int().min(1).max(20).optional().default(5),
  cancelDeadlineHours: z.number().int().min(0).max(72).optional().default(4),
  durationHours: z.number().min(0.5).max(12).optional().default(2),
  whatsappGroupUrl: z.string().optional().nullable(),
});

export const updatePeladaSchema = createPeladaSchema.partial();

export const rsvpSchema = z.object({
  status: z.enum(['CONFIRMED', 'DECLINED']),
  isGoalkeeper: z.boolean().optional().default(false),
  position: z.string().optional().nullable(),
});

export const joinByCodeSchema = z.object({
  inviteCode: z.string().min(3, 'Codigo de convite invalido'),
});

export const addGuestSchema = z.object({
  guestName: z.string().min(2, 'Nome do convidado deve ter pelo menos 2 caracteres'),
  isGoalkeeper: z.boolean().optional().default(false),
  position: z.string().optional().nullable(),
});

export const updatePaymentSchema = z.object({
  paymentStatus: z.enum(['PENDING', 'WAITING_CONFIRMATION', 'PAID', 'EXEMPT']),
});

export const updateRoleSchema = z.object({
  role: z.enum(['CO_ORGANIZER', 'PLAYER']),
});

/** Organizador ajusta a situacao de alguem na lista (sem passar pelo limite de vagas) */
export const updatePlayerStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'WAITLIST', 'DECLINED', 'INVITED']),
  isGoalkeeper: z.boolean().optional(),
});

export const updateCheckinSchema = z.object({
  attendanceStatus: z.enum(['PENDING', 'PRESENT', 'INJURED', 'NO_SHOW']).optional(),
  memberType: z.enum(['MENSALISTA', 'DIARISTA']).optional(),
});

export const batchCheckinSchema = z.object({
  attendanceStatus: z.enum(['PENDING', 'PRESENT', 'INJURED']),
  playerIds: z.array(z.string()).optional(),
});

export const updateGameConfigSchema = z.object({
  matchDurationMinutes: z.number().int().min(1).max(120).optional(),
  playersPerTeam: z.number().int().min(1).max(20).optional(),
  gameMode: z.enum(['FIXED_TEAMS', 'WINNER_STAYS_QUEUE']).optional(),
  drawMode: z.enum(['POSITION', 'RANDOM', 'MANUAL', 'BALANCED']).optional(),
  fixedTeamsCount: z.number().int().min(2).max(8).optional(),
  teamNames: z.array(z.string().min(1).max(60)).min(2).max(8).optional(),
  maxConsecutiveWins: z.number().int().min(0).max(20).optional(),
  teamColors: z
    .record(z.string().min(1).max(60), z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor invalida').nullable())
    .optional(),
  automation: z
    .object({
      nextListDaysBefore: z.number().int().min(0).max(6),
      closeVotingHours: z.union([z.literal(0), z.literal(6), z.literal(12), z.literal(24), z.literal(48)]),
      paymentReminder: z.boolean(),
      rsvpReminder: z.boolean(),
    })
    .partial()
    .optional(),
});

export const updateVotingStatusSchema = z.object({
  votingStatus: z.enum(['OPEN', 'CLOSED']),
});

export const updateStatsSchema = z.object({
  goals: z.number().int().min(0),
  assists: z.number().int().min(0),
  ownGoals: z.number().int().min(0).optional(),
});

export const voteMvpSchema = z.object({
  targetPlayerId: z.string().min(1, 'Selecione um jogador'),
});

export const voteGoalkeeperSchema = z.object({
  targetPlayerId: z.string().min(1, 'Selecione um goleiro'),
});

export const recordMatchSchema = z.object({
  teamAName: z.string().min(1, 'Time A e obrigatorio'),
  teamBName: z.string().min(1, 'Time B e obrigatorio'),
  scoreA: z.number().int().min(0),
  scoreB: z.number().int().min(0),
  leavingTeamName: z.string().optional(),
});

export const drawTeamsSchema = z.object({
  playersPerTeam: z.number().int().min(1).max(20).optional(),
  balancedByPosition: z.boolean().optional(),
  teamNames: z.array(z.string().min(1).max(60)).min(2).max(10).optional(),
  gameMode: z.enum(['FIXED_TEAMS', 'WINNER_STAYS_QUEUE']).optional(),
  drawMode: z.enum(['POSITION', 'RANDOM', 'MANUAL', 'BALANCED']).optional(),
  fixedTeamsCount: z.number().int().min(2).max(8).optional(),
  maxConsecutiveWins: z.number().int().min(0).max(20).optional(),
});

export const liveGoalSchema = z.object({
  teamName: z.string().min(1).max(60),
  scorerId: z.string().min(1).optional().nullable(),
  assistId: z.string().min(1).optional().nullable(),
  ownGoal: z.boolean().optional().default(false),
});

export const liveMatchupSchema = z.object({
  teamAName: z.string().min(1).max(60),
  teamBName: z.string().min(1).max(60),
});

export const liveTimerSchema = z.object({
  action: z.enum(['START', 'PAUSE', 'RESET']),
});

export const teamPhotoSchema = z.object({
  teamName: z.string().min(1).max(60),
  photoUrl: z
    .string()
    .max(400_000)
    .regex(/^data:image\/(png|jpe?g|webp);base64,|^https?:\/\//i, 'Foto invalida')
    .nullable(),
});

export const expenseSchema = z.object({
  description: z.string().trim().min(2, 'Descreva a despesa').max(80),
  amount: z.number().positive('Valor precisa ser maior que zero').max(100000),
  spentAt: z.string().datetime().optional(),
});

export const voteLineupSchema = z.object({
  goalkeeperId: z.string().min(1, 'Escolha o goleiro'),
  lineIds: z.array(z.string().min(1)).min(1).max(10),
});

/** Voto completo: MVP + selecao da pelada, enviados juntos */
export const voteBallotSchema = z.object({
  mvpPlayerId: z.string().min(1, 'Escolha o MVP'),
  lineup: z
    .object({
      goalkeeperId: z.string().min(1, 'Escolha o goleiro'),
      lineIds: z.array(z.string().min(1)).min(1).max(10),
    })
    .optional(),
});

/** Organizador inclui alguem na votacao: um membro da lista ou um convidado novo */
export const votingParticipantSchema = z
  .object({
    playerId: z.string().min(1).optional(),
    guestName: z.string().trim().min(2).max(40).optional(),
    isGoalkeeper: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.playerId) !== Boolean(v.guestName), { message: 'Escolha um membro ou digite um nome' });

export const skillRatingSchema = z.object({
  playerKey: z.string().regex(/^(u|g):.{1,120}$/),
  rating: z.number().int().min(1).max(5).nullable(),
});

export const updatePeladaStatusSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'FINISHED']),
});

export const setManualTeamsSchema = z.object({
  teams: z.array(
    z.object({
      name: z.string().min(1).max(60),
      playerIds: z.array(z.string().min(1)),
    })
  ).min(1),
});

export const adjustTeamsSchema = z.object({
  action: z.enum(['SWAP', 'MOVE', 'REMOVE']),
  playerId: z.string().min(1),
  otherPlayerId: z.string().min(1).optional(),
  /** nome do time ou 'QUEUE' */
  to: z.string().min(1).max(60).optional(),
});

export type CreatePeladaInput = z.infer<typeof createPeladaSchema>;
export type UpdatePeladaInput = z.infer<typeof updatePeladaSchema>;
export type RsvpInput = z.infer<typeof rsvpSchema>;
export type JoinByCodeInput = z.infer<typeof joinByCodeSchema>;
export type AddGuestInput = z.infer<typeof addGuestSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type UpdatePlayerStatusInput = z.infer<typeof updatePlayerStatusSchema>;
export type UpdateCheckinInput = z.infer<typeof updateCheckinSchema>;
export type BatchCheckinInput = z.infer<typeof batchCheckinSchema>;
export type UpdateGameConfigInput = z.infer<typeof updateGameConfigSchema>;
export type UpdateVotingStatusInput = z.infer<typeof updateVotingStatusSchema>;
export type UpdateStatsInput = z.infer<typeof updateStatsSchema>;
export type VoteBallotInput = z.infer<typeof voteBallotSchema>;
export type VotingParticipantInput = z.infer<typeof votingParticipantSchema>;
export type VoteMvpInput = z.infer<typeof voteMvpSchema>;
export type VoteGoalkeeperInput = z.infer<typeof voteGoalkeeperSchema>;
export type RecordMatchInput = z.infer<typeof recordMatchSchema>;
export type DrawTeamsInput = z.infer<typeof drawTeamsSchema>;
export type UpdatePeladaStatusInput = z.infer<typeof updatePeladaStatusSchema>;
export type LiveGoalInput = z.infer<typeof liveGoalSchema>;
export type LiveMatchupInput = z.infer<typeof liveMatchupSchema>;
export type LiveTimerInput = z.infer<typeof liveTimerSchema>;
export type TeamPhotoInput = z.infer<typeof teamPhotoSchema>;
export type SetManualTeamsInput = z.infer<typeof setManualTeamsSchema>;
export type AdjustTeamsInput = z.infer<typeof adjustTeamsSchema>;
