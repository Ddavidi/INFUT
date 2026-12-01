// Type definitions for INFUT

export interface UserStats {
  totalGames: number;
  totalGoals: number;
  totalAssists: number;
  totalWins: number;
  organizedCount: number;
  mvpVotes: number;
  goalkeeperVotes: number;
  noShows: number;
  attendanceRate: number;
}

export interface RankingPlayer {
  id: string;
  name: string;
  sport: string | null;
  position: string | null;
  region: string | null;
  photoUrl?: string | null;
  totalGames: number;
  totalGoals: number;
  totalAssists: number;
  totalWins: number;
  mvpVotes: number;
  goalkeeperVotes: number;
  attendanceRate: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  sport: string | null;
  position: string | null;
  photoUrl: string | null;
  region: string | null;
  instagram?: string | null;
  favoriteTeam?: string | null;
  idol?: string | null;
  createdAt: string;
  updatedAt?: string;
  stats?: UserStats;
  /** false quando a conta ainda precisa confirmar o e-mail */
  emailVerified?: boolean;
}

export interface ProfileExtras {
  photoUrl?: string | null;
  instagram?: string | null;
  favoriteTeam?: string | null;
  idol?: string | null;
  sport?: string | null;
  position?: string | null;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export type PlayerRole = 'ORGANIZER' | 'CO_ORGANIZER' | 'PLAYER';
/** INVITED = ainda nao respondeu (edicao nova da pelada) */
export type PlayerStatus = 'CONFIRMED' | 'WAITLIST' | 'DECLINED' | 'INVITED';
export type PaymentStatus = 'PENDING' | 'WAITING_CONFIRMATION' | 'PAID' | 'EXEMPT';
export type MemberType = 'MENSALISTA' | 'DIARISTA';
export type AttendanceStatus = 'PENDING' | 'PRESENT' | 'INJURED' | 'NO_SHOW';
export type PeladaLifecycleStatus = 'OPEN' | 'IN_PROGRESS' | 'FINISHED';
export type PeladaGameMode = 'WINNER_STAYS_QUEUE' | 'FIXED_TEAMS';
export type PeladaDrawMode = 'POSITION' | 'RANDOM' | 'MANUAL' | 'BALANCED';
export type PeladaVotingStatus = 'OPEN' | 'CLOSED';

export interface PeladaGameConfig {
  matchDurationMinutes: number;
  playersPerTeam: number;
  gameMode: PeladaGameMode;
  drawMode: PeladaDrawMode;
  fixedTeamsCount: number;
  teamNames: string[];
  maxConsecutiveWins?: number;
  maxMensalistas?: number;
  mensalistasLimitMode?: 'AUTO' | 'MANUAL';
  teamPhotos?: Record<string, string>;
  teamColors?: Record<string, string>;
  automation?: AutomationConfig;
}

export interface AutomationConfig {
  /** abre a lista da proxima edicao N dias antes (0 = desligado) */
  nextListDaysBefore: number;
  /** fecha a votacao do MVP N horas depois do fim (0 = desligado) */
  closeVotingHours: 0 | 6 | 12 | 24 | 48;
  /** lembrete do Pix no dia seguinte e 3 dias depois */
  paymentReminder: boolean;
  /** lembra quem nao respondeu (2 dias antes e no dia) */
  rsvpReminder?: boolean;
}

export interface LiveGoalEvent {
  id: string;
  teamName: string;
  scorerId: string | null;
  scorerName: string | null;
  assistId: string | null;
  assistName: string | null;
  ownGoal: boolean;
  minute: number | null;
  createdAt: string;
}

export interface LiveMatch {
  teamAName: string;
  teamBName: string;
  events: LiveGoalEvent[];
  timer: { running: boolean; startedAt: number | null; accumulatedMs: number };
  scoreA: number;
  scoreB: number;
  elapsedMs: number;
}

export interface PeladaPlayer {
  id: string;
  peladaId: string;
  userId: string | null;
  guestName: string | null;
  displayName: string;
  role: PlayerRole;
  status: PlayerStatus;
  isGoalkeeper: boolean;
  position: string | null;
  paymentStatus: PaymentStatus;
  memberType: MemberType;
  attendanceStatus: AttendanceStatus;
  goals: number;
  assists: number;
  /** gols contra */
  ownGoals?: number;
  /** So para quem organiza: nivel do jogador (sorteio equilibrado) */
  skillKey?: string;
  skillRating?: number | null;
  skillAuto?: number;
  skillGames?: number;
  wins: number;
  votedMvpForId: string | null;
  votedGoalkeeperForId: string | null;
  joinedAt: string;
  unitPrice?: number;
  user?: {
    id: string;
    name: string;
    email: string;
    sport: string | null;
    position: string | null;
    photoUrl: string | null;
    region: string | null;
    instagram?: string | null;
    favoriteTeam?: string | null;
    idol?: string | null;
  } | null;
}

export interface DrawnTeamPlayer {
  id: string;
  name: string;
  position: string | null;
  isGoalkeeper: boolean;
  /** jogador de linha no gol porque o time nao tem goleiro */
  improvisedGoalkeeper?: boolean;
}

export type RotationSource = 'QUEUE' | 'POOL' | 'TEAM' | 'OUTSIDE';

export interface RotationRecord {
  headline: string;
  at: string;
  teams: {
    name: string;
    entered: { id: string; name: string; source: RotationSource; goalkeeper: boolean }[];
    left: { id: string; name: string }[];
  }[];
}

export interface PeladaRankingEntry {
  key: string;
  name: string;
  photoUrl: string | null;
  userId: string | null;
  games: number;
  goals: number;
  assists: number;
  ownGoals: number;
  wins: number;
  mvps: number;
  /** vezes na Selecao da semana */
  teamOfWeek?: number;
  /** defesa (automatico, partidas com escalacao registrada) */
  matches?: number;
  cleanSheets?: number;
  goalsConceded?: number;
  plusMinus?: number;
  bestUnbeaten?: number;
  gkMatches?: number;
  gkCleanSheets?: number;
}

export type SeasonAwardKind =
  | 'TOP_SCORER'
  | 'TOP_ASSISTS'
  | 'MVP'
  | 'MOST_WINS'
  | 'IRON_MAN'
  | 'WALL';

export interface SeasonAward {
  kind: SeasonAwardKind;
  title: string;
  value: number;
  unit: string;
  winners: { key: string; name: string; photoUrl: string | null; userId: string | null }[];
}

export interface SeasonInfo {
  id: string;
  label: string;
  shortLabel: string;
}

export interface PeladaRanking {
  editionsCount: number;
  edition: PeladaRankingEntry[];
  series: PeladaRankingEntry[];
  seasons?: SeasonInfo[];
  season?: SeasonInfo & {
    inProgress: boolean;
    editionsCount: number;
    entries: PeladaRankingEntry[];
    awards: SeasonAward[];
  };
}

export interface SeasonMedal {
  seriesId: string;
  peladaTitle: string;
  seasonId: string;
  seasonLabel: string;
  inProgress: boolean;
  kind: SeasonAwardKind;
  title: string;
  value: number;
  unit: string;
  shared: boolean;
}

export interface MonthlyCashDebtor {
  key: string;
  name: string;
  photoUrl: string | null;
  amount: number;
  waiting: number;
  items: { editionId: string; dateTime: string; amount: number; status: PaymentStatus; monthly: boolean }[];
}

export interface MonthlyCash {
  month: string;
  label: string;
  months: { key: string; label: string }[];
  totals: {
    received: number;
    waiting: number;
    pending: number;
    expected: number;
    paidPct: number;
    expenses?: number;
    balance?: number;
  };
  expenses?: { id: string; description: string; amount: number; spentAt: string }[];
  editions: { id: string; dateTime: string; status: string; players: number; received: number; open: number }[];
  monthly: {
    members: { key: string; name: string; photoUrl: string | null; amount: number; status: PaymentStatus }[];
    paidCount: number;
  };
  debtors: MonthlyCashDebtor[];
}

export interface DrawnTeam {
  name: string;
  players: DrawnTeamPlayer[];
  consecutiveWins?: number;
  /** Soma do nivel dos jogadores de linha (sorteio equilibrado) */
  strength?: number;
}

export interface MatchRecord {
  id: string;
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winner: string;
  finishedAt: string;
  leavingTeamName?: string;
  events?: LiveGoalEvent[];
}

export interface FinancialSummary {
  unitPrice: number;
  goalkeeperPrice?: number;
  monthlyPrice?: number;
  totalExpected: number;
  totalPaid: number;
  paidCount: number;
  waitingCount: number;
  pendingCount: number;
  exemptCount: number;
}

export interface MvpRankEntry {
  playerId: string;
  displayName: string;
  votes: number;
}

export interface PeladaPastEdition {
  id: string;
  title: string;
  dateTime: string;
  durationHours?: number;
  status: PeladaLifecycleStatus;
  votingStatus?: PeladaVotingStatus;
  inviteCode: string;
  matchesCount: number;
  matches: MatchRecord[];
  confirmedCount: number;
  teams: DrawnTeam[];
  mvp: {
    playerId: string;
    displayName: string;
    photoUrl?: string | null;
    votes: number;
  } | null;
  mvpWinner?: {
    playerId?: string;
    id?: string;
    displayName: string;
    photoUrl?: string | null;
    votes: number;
  } | null;
}

export interface Pelada {
  id: string;
  seriesId?: string | null;
  title: string;
  sport: string;
  dateTime: string;
  location: string;
  locationAddress: string | null;
  price: number | null;
  priceGoalkeeper?: number | null;
  priceMonthly?: number | null;
  isRecurring: boolean;
  recurrenceDay: string | null;
  recurrenceDays?: string | null;
  maxPlayers: number | null;
  inviteCode: string;
  isPublic: boolean;
  pixKey: string | null;
  goalkeepersExempt: boolean;
  playersPerTeam: number;
  cancelDeadlineHours: number;
  durationHours: number;
  whatsappGroupUrl: string | null;
  status: PeladaLifecycleStatus;
  organizerId: string;
  createdAt: string;
  updatedAt: string;
  syncVersion?: string;
  serverNow?: number;
  liveMatch?: LiveMatch | null;
  pastEditionsCount?: number;
  pastEditions?: PeladaPastEdition[];
  /** edicoes anteriores encerradas com a votacao ainda aberta (detalhe da pelada) */
  openVotingEditions?: { id: string; dateTime: string }[];
  /** edicao anterior com votacao aberta (lista da Home) */
  openVotingEdition?: { id: string; dateTime: string } | null;
  activeEditionId?: string;
  isLatestEdition?: boolean;
  organizer: {
    id: string;
    name: string;
    email?: string;
    photoUrl: string | null;
    region?: string | null;
  };
  players: PeladaPlayer[];
  teams: DrawnTeam[];
  waitingQueue?: DrawnTeamPlayer[];
  lastLoserPool?: DrawnTeamPlayer[];
  lastRotationSummary?: string | null;
  lastRotation?: RotationRecord | null;
  /** da para desfazer a ultima partida encerrada (nada mudou depois) */
  canUndoLastMatch?: boolean;
  gameConfig?: PeladaGameConfig;
  mensalistasLimitMode?: 'AUTO' | 'MANUAL';
  maxMensalistas?: number;
  configuredMaxMensalistas?: number;
  confirmedMensalistasCount?: number;
  confirmedAvulsosCount?: number;
  declinedMensalistasCount?: number;
  totalMensalistasCount?: number;
  reservedMensalistasSlots?: number;
  avulsoSlotsLimit?: number | null;
  votingStatus?: PeladaVotingStatus;
  /** quando a votacao fecha sozinha (automacao), se estiver aberta */
  votingClosesAt?: string | null;
  /** Selecao da pelada (escalacao votada no pos-jogo) */
  lineup?: PeladaLineup;
  /** quem foi a pelada: so eles votam e recebem voto */
  votingCandidateIds?: string[];
  /** votos de cada um (so depois de fechar a votacao) */
  ballots?: PeladaBallot[] | null;
  /** quem ainda nao votou (so o nome; o voto e secreto) */
  pendingVoters?: {
    mvp: { id: string; name: string; photoUrl: string | null }[];
    lineup: { id: string; name: string; photoUrl: string | null }[];
  } | null;
  votesCastCount?: number;
  eligibleVotersCount?: number;
  matches: MatchRecord[];
  confirmedCount: number;
  confirmedFieldCount: number;
  confirmedGoalkeepersCount: number;
  waitlistCount: number;
  myRole: PlayerRole | null;
  myStatus: PlayerStatus | null;
  myPlayer: PeladaPlayer | null;
  financialSummary: FinancialSummary;
  mvpRanking: MvpRankEntry[];
  goalkeeperRanking: MvpRankEntry[];
}

export interface CreatePeladaInput {
  title: string;
  sport: string;
  dateTime: string;
  location: string;
  locationAddress?: string | null;
  price?: number | null;
  priceGoalkeeper?: number | null;
  priceMonthly?: number | null;
  isRecurring?: boolean;
  recurrenceDay?: string | null;
  recurrenceDays?: string | null;
  maxPlayers?: number | null;
  maxMensalistas?: number | null;
  mensalistasLimitMode?: 'AUTO' | 'MANUAL';
  isPublic?: boolean;
  pixKey?: string | null;
  goalkeepersExempt?: boolean;
  playersPerTeam?: number;
  cancelDeadlineHours?: number;
  durationHours?: number;
  whatsappGroupUrl?: string | null;
}

export interface UpdateProfileInput {
  name?: string;
  sport?: string;
  position?: string;
  photoUrl?: string | null;
  region?: string | null;
  instagram?: string | null;
  favoriteTeam?: string | null;
  idol?: string | null;
}


export interface LineupPickResult {
  id: string;
  name: string;
  photoUrl: string | null;
  votes: number;
  goals: number;
  assists: number;
  wins: number;
}

export interface PeladaLineup {
  /** jogadores de linha da selecao */
  size: number;
  /** jogadores por linha do campo, da defesa ao ataque */
  formation: number[];
  /** quantas pessoas ja montaram */
  votesCount: number;
  myVote: { goalkeeperId: string | null; lineIds: string[] } | null;
  /** resultado (so depois de fechar a votacao) */
  teamOfTheDay: {
    voters: number;
    goalkeeper: LineupPickResult | null;
    line: LineupPickResult[];
    /** linha na ordem do campo (defesa -> ataque) */
    lineBySlot?: LineupPickResult[];
  } | null;
}

export interface BallotPerson {
  id: string;
  name: string;
  photoUrl: string | null;
}

/** Voto de uma pessoa (aberto depois de fechar a votacao) */
export interface PeladaBallot {
  voter: BallotPerson;
  mvp: BallotPerson | null;
  lineup: { goalkeeper: BallotPerson | null; line: (BallotPerson | null)[] } | null;
}
