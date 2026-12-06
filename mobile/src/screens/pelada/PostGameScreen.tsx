// Post-Game Screen — 2-Step MVP Voting (Pop-up Modal), Compact Stats & Weekly Cycle
import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppStackParamList } from '../../navigation';
import {
  getPeladaById,
  startNextPeladaCycle,
  updatePeladaStatus,
  updatePeladaVotingStatus,
  updatePlayerCheckin,
  updatePlayerStats,
  voteBallot,
  addVotingParticipant,
} from '../../services/peladaService';
import { Pelada, PeladaPlayer } from '../../types';
import { colors, fonts, spacing, borderRadius, shadows, layout, themed } from '../../constants/theme';
import { showConfirm, showMessage } from '../../utils/alerts';
import { formatPeladaSchedule } from '../../utils/dateTime';
import { buildInviteUrl, shareOrCopyText } from '../../utils/inviteLink';
import { useResponsive } from '../../hooks/useResponsive';
import { usePeladaLiveSync } from '../../hooks/usePeladaLiveSync';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../../components/ui/Avatar';
import { LifecycleStepper } from '../../components/pelada/LifecycleStepper';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { SummaryCardModal } from '../../components/pelada/SummaryCardModal';
import { LineupPitch } from '../../components/pelada/LineupPitch';
import { LineupVoteModal } from '../../components/pelada/LineupVoteModal';
import { NotVotedBadge, PendingVoters } from '../../components/pelada/PendingVoters';
import { BallotsCard, VotingRevealModal } from '../../components/pelada/VotingResult';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildDaySummary } from '../../utils/daySummary';
import { canMakeSummaryImage } from '../../utils/summaryCard';
import { StatsSheetModal } from '../../components/pelada/StatsSheetModal';
import { getTeamColor } from '../../utils/teamColors';

type Props = NativeStackScreenProps<AppStackParamList, 'PostGame'>;

const HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

export function PostGameScreen({ navigation, route }: Props) {
  const { peladaId } = route.params;
  const { isDesktop, containerMaxWidth, pagePadding, topSpace } = useResponsive();

  const [pelada, setPelada] = useState<Pelada | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [lineupOpen, setLineupOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const revealChecked = React.useRef<string | null>(null);

  // quando a votacao fecha, mostra o resultado uma vez para cada pessoa
  React.useEffect(() => {
    if (!pelada || pelada.votingStatus !== 'CLOSED') return;
    const hasResult = pelada.mvpRanking.length > 0 || Boolean(pelada.lineup?.teamOfTheDay);
    if (!hasResult || revealChecked.current === pelada.id) return;
    revealChecked.current = pelada.id;
    const key = `@infut_reveal_${pelada.id}`;
    AsyncStorage.getItem(key)
      .then((seen) => {
        if (!seen) {
          setRevealOpen(true);
          AsyncStorage.setItem(key, '1').catch(() => undefined);
        }
      })
      .catch(() => undefined);
  }, [pelada]);
  const [lineupSaving, setLineupSaving] = useState(false);
  const closeCard = useCallback(() => setCardOpen(false), []);
  // so recalcula ao abrir o card, para a previa nao piscar a cada sincronizacao
  const daySummary = useMemo(
    () => (cardOpen && pelada ? buildDaySummary(pelada) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cardOpen]
  );

  // Pop-ups & Collapsibles to keep vertical screen compact
  const [showVoteModal, setShowVoteModal] = useState(false);
  const [voteSearch, setVoteSearch] = useState('');
  const [showAbsenceModal, setShowAbsenceModal] = useState(false);
  const [showStatsSheet, setShowStatsSheet] = useState(false);
  // questionario de votacao: passo 1 escolhe o MVP (guardado aqui), passo 2 monta a selecao e envia tudo
  const [ballotMvpId, setBallotMvpId] = useState<string | null>(null);
  const [showAddVoter, setShowAddVoter] = useState(false);
  const [newGuestName, setNewGuestName] = useState('');
  const [expandRankingList, setExpandRankingList] = useState(false);
  const [expandMatches, setExpandMatches] = useState(true);
  const [showAllStats, setShowAllStats] = useState(false);
  useEscapeKey(showVoteModal || showAbsenceModal, () => {
    setShowVoteModal(false);
    setShowAbsenceModal(false);
  });

  const loadPelada = useCallback(async () => {
    try {
      const data = await getPeladaById(peladaId);
      setPelada(data);
    } catch (error: any) {
      const msg = error.response?.data?.error || 'Erro ao carregar pós-jogo';
      showMessage('Erro', msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [peladaId]);

  useFocusEffect(
    useCallback(() => {
      loadPelada();
    }, [loadPelada])
  );

  // Tempo real: quando alguem muda algo na pelada, atualiza esta tela sozinha
  const silentReload = useCallback(async () => {
    try {
      setPelada(await getPeladaById(peladaId));
    } catch {
      // ignora falhas pontuais; tenta no proximo ciclo
    }
  }, [peladaId]);
  usePeladaLiveSync(peladaId, { currentVersion: pelada?.syncVersion, reload: silentReload });

  const canManage = pelada?.myRole === 'ORGANIZER' || pelada?.myRole === 'CO_ORGANIZER';

  async function runAction(fn: () => Promise<Pelada>, successToast?: string) {
    setActionLoading(true);
    try {
      const updated = await fn();
      setPelada(updated);
      if (successToast) {
        showMessage('Pronto', successToast);
      }
    } catch (error: any) {
      const msg = error.response?.data?.error || 'Não foi possível concluir a ação';
      showMessage('Erro', msg);
    } finally {
      setActionLoading(false);
    }
  }

  function handleReopenLive() {
    if (!pelada) return;
    showConfirm(
      'Reabrir Pelada ao Vivo',
      'Deseja voltar a pelada para "Em andamento" caso ainda falte registrar gols ou partidas?',
      async () => {
        setActionLoading(true);
        try {
          await updatePeladaStatus(pelada.id, 'IN_PROGRESS');
          navigation.replace('LivePelada', { peladaId: pelada.id });
        } catch (error: any) {
          showMessage('Erro', error.response?.data?.error || 'Não foi possível reabrir');
        } finally {
          setActionLoading(false);
        }
      },
      'Reabrir'
    );
  }

  function handleCloseVoting() {
    if (!pelada) return;
    const votesCast = pelada.votesCastCount ?? 0;
    showConfirm(
      'Encerrar Votação e Revelar MVP',
      votesCast === 0
        ? 'Nenhum voto foi registrado ainda. Deseja encerrar a votação mesmo assim?'
        : `${votesCast} voto(s) já foram registrados. Ao encerrar, o vencedor do MVP será revelado para todos os participantes.`,
      () =>
        runAction(
          () => updatePeladaVotingStatus(pelada.id, 'CLOSED')
        ),
      'Encerrar e Revelar'
    );
  }

  function handleReopenVoting() {
    if (!pelada) return;
    showConfirm(
      'Reabrir Votação',
      'A votação voltará a ficar aberta e os resultados ficarão ocultos até o novo encerramento.',
      () => runAction(() => updatePeladaVotingStatus(pelada.id, 'OPEN')),
      'Reabrir Votação'
    );
  }

  async function handleSharePostGameWhatsApp() {
    if (!pelada) return;
    const confirmed = pelada.players.filter((p) => p.status === 'CONFIRMED');
    const ranked = [...confirmed].sort(
      (a, b) =>
        b.goals * 3 + b.assists * 2 + b.wins - (a.goals * 3 + a.assists * 2 + a.wins)
    );
    const highlights = ranked
      .filter((p) => p.goals > 0 || p.assists > 0 || p.wins > 0)
      .slice(0, 5);

    const mvpLine =
      pelada.mvpRanking.length > 0
        ? `\n\n*MVP da Pelada:* ${pelada.mvpRanking[0].displayName} (${pelada.mvpRanking[0].votes} voto(s))`
        : '';

    const matchesBlock =
      pelada.matches.length > 0
        ? `\n\n*Placares da Rodada:*\n` +
          pelada.matches
            .map(
              (m) =>
                `• ${m.teamAName} ${m.scoreA} x ${m.scoreB} ${m.teamBName} (${
                  m.winner === 'EMPATE' ? 'Empate' : m.winner
                })`
            )
            .join('\n')
        : '';

    const highlightsBlock =
      highlights.length > 0
        ? `\n\n*Destaques em Campo:*\n` +
          highlights
            .map(
              (p, idx) =>
                `${idx + 1}. ${p.displayName} — ${p.goals}G • ${p.assists}A • ${p.wins}V${p.ownGoals ? ` • ${p.ownGoals} contra` : ''}`
            )
            .join('\n')
        : '';

    const message =
      `*Resenha Pós-Jogo — ${pelada.title}*\n` +
      `${formatPeladaSchedule(pelada.dateTime, pelada.durationHours)}` +
      mvpLine +
      matchesBlock +
      highlightsBlock +
      `\n\nConfira no INFUT: ${buildInviteUrl(pelada.inviteCode)}`;

    await shareOrCopyText(
      'Resenha copiada',
      message,
      'Resumo pós-jogo e MVP copiados para colar no WhatsApp.'
    );
  }

  function handleStartNextCycle() {
    if (!pelada) return;
    showConfirm(
      'Preparar Próxima Pelada (+7 dias)',
      `Será criada a pelada da próxima semana mantendo o código #${pelada.inviteCode}, os membros do grupo e todas as regras configuradas. Os dados e votos desta edição continuam salvos no histórico.`,
      async () => {
        setActionLoading(true);
        try {
          const nextPelada = await startNextPeladaCycle(pelada.id);
          showMessage(
            'Próxima semana criada',
            `Pelada aberta para a próxima semana com o código #${nextPelada.inviteCode}.`
          );
          navigation.replace('PeladaDetails', { peladaId: nextPelada.id });
        } catch (error: any) {
          showMessage(
            'Erro',
            error.response?.data?.error || 'Não foi possível preparar a próxima pelada'
          );
        } finally {
          setActionLoading(false);
        }
      },
      'Criar Próxima Semana'
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <View style={styles.stateCard}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>Carregando pós-jogo…</Text>
        </View>
      </View>
    );
  }

  if (!pelada) {
    return (
      <View style={styles.centered}>
        <View style={styles.stateCard}>
          <Text style={styles.stateText}>Pelada não encontrada.</Text>
          <TouchableOpacity style={styles.backPillBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>← Voltar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const allConfirmed: PeladaPlayer[] = pelada.players.filter((p) => p.status === 'CONFIRMED');
  // so quem foi a pelada vota e recebe voto (lista ja vem em ordem alfabetica)
  const candidateIds = pelada.votingCandidateIds ? new Set(pelada.votingCandidateIds) : null;
  const eligibleForVoting = allConfirmed.filter((p) =>
    candidateIds ? candidateIds.has(p.id) : p.attendanceStatus !== 'NO_SHOW'
  );
  const iWent = Boolean(pelada.myPlayer && eligibleForVoting.some((p) => p.id === pelada.myPlayer!.id));
  const sortedStats = [...allConfirmed].sort(
    (a, b) =>
      b.goals * 3 +
      b.assists * 2 +
      b.wins -
      (a.goals * 3 + a.assists * 2 + a.wins)
  );
  const displayedStats = showAllStats ? sortedStats : sortedStats.slice(0, 5);
  const noShowCount = allConfirmed.filter((p) => p.attendanceStatus === 'NO_SHOW').length;

  const votingStatus = pelada.votingStatus || 'OPEN';
  const isVotingOpen = votingStatus === 'OPEN';
  const canVote = iWent || canManage;
  const hasVotedMvp = Boolean(pelada.myPlayer?.votedMvpForId);
  const myMvpTarget = allConfirmed.find((p) => p.id === pelada.myPlayer?.votedMvpForId);

  const votesCast = pelada.votesCastCount ?? 0;
  const eligibleCount = pelada.eligibleVotersCount ?? eligibleForVoting.length;
  const voteProgressPct =
    eligibleCount > 0 ? Math.min(100, Math.round((votesCast / eligibleCount) * 100)) : 0;

  // ninguem vota em si mesmo
  const filteredVoteCandidates = eligibleForVoting.filter((p) => p.id !== pelada.myPlayer?.id).filter((p) => {
    const q = voteSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.displayName.toLowerCase().includes(q) ||
      (p.position || '').toLowerCase().includes(q)
    );
  });

  const photoOf = (playerId: string) => allConfirmed.find((p) => p.id === playerId)?.user?.photoUrl;
  const totalGoals = pelada.matches.reduce((n, m) => n + m.scoreA + m.scoreB, 0);
  // lideres de cada destaque: em caso de empate, volta todo mundo que dividiu o topo
  const topBy = (key: 'goals' | 'assists' | 'wins') => {
    const best = Math.max(0, ...allConfirmed.map((p) => p[key] || 0));
    if (best <= 0) return [];
    return allConfirmed
      .filter((p) => (p[key] || 0) === best)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  };
  const firstName = (name: string) => name.split(' ')[0];
  const joinNames = (list: { displayName: string }[]) => {
    const names = list.map((p) => firstName(p.displayName));
    if (names.length <= 1) return names[0] || '';
    if (names.length <= 3) return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
    return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
  };
  const artilheiro = topBy('goals');
  const garcom = topBy('assists');
  const vencedor = topBy('wins');
  const mvp = !isVotingOpen && pelada.mvpRanking.length > 0 ? pelada.mvpRanking[0] : null;
  const mvpPlayer = mvp ? allConfirmed.find((p) => p.id === mvp.playerId) : null;

  // ===== Selecao da pelada =====
  const lineup = pelada.lineup;
  const canVoteLineup = iWent;
  const lineupCandidates = eligibleForVoting.filter((p) => p.id !== pelada.myPlayer?.id);
  const slotOf = (id: string | null | undefined) => {
    const p = id ? allConfirmed.find((x) => x.id === id) : null;
    return p ? { id: p.id, name: p.displayName, photoUrl: p.user?.photoUrl || null } : null;
  };

  const hasVotedLineup = Boolean(lineup?.myVote);
  // voto completo: MVP e, para quem jogou, a selecao
  const ballotComplete = hasVotedMvp && (!canVoteLineup || hasVotedLineup);
  const ballotStarted = hasVotedMvp || hasVotedLineup;
  const pendingBallot = pelada.pendingVoters ? pelada.pendingVoters.ballot ?? pelada.pendingVoters.mvp : null;

  function startBallot() {
    setVoteSearch('');
    setBallotMvpId(null);
    setShowVoteModal(true);
  }

  async function sendBallot(mvpPlayerId: string, vote?: { goalkeeperId: string; lineIds: string[] }) {
    if (!pelada) return;
    setLineupSaving(true);
    try {
      setPelada(await voteBallot(pelada.id, { mvpPlayerId, lineup: vote }));
      setLineupOpen(false);
      setShowVoteModal(false);
      setBallotMvpId(null);
      showMessage('Voto enviado', 'Seu MVP e sua seleção foram registrados. O resultado sai quando a votação encerrar.');
    } catch (error: any) {
      showMessage('Votação', error.response?.data?.error || 'Não foi possível enviar agora.');
    } finally {
      setLineupSaving(false);
    }
  }

  /** passo 1: escolheu o MVP. Quem jogou segue para a selecao; o organizador que nao jogou ja envia. */
  function pickMvp(playerId: string) {
    if (canVoteLineup) {
      setBallotMvpId(playerId);
      setShowVoteModal(false);
      setLineupOpen(true);
    } else {
      sendBallot(playerId);
    }
  }

  function handleSubmitLineup(vote: { goalkeeperId: string; lineIds: string[] }) {
    if (!ballotMvpId) {
      // nao deveria acontecer: volta ao passo 1
      setLineupOpen(false);
      startBallot();
      return;
    }
    sendBallot(ballotMvpId, vote);
  }

  const team = lineup?.teamOfTheDay;
  // no resultado, os mais votados ficam mais a frente
  const resultLine = team ? team.lineBySlot || [...team.line].reverse() : [];
  // com a votacao aberta, a selecao faz parte do cartao de votacao (questionario unico)
  const lineupCard = lineup ? (
    isVotingOpen ? null : team && (team.goalkeeper || team.line.length > 0) ? (
      <View style={styles.pgCard}>
        <View style={styles.pgHeadRow}>
          <Ionicons name="shirt" size={18} color={colors.gold} />
          <Text style={styles.pgTitle}>Seleção da pelada</Text>
          <Text style={styles.pgMeta}>
            {team.voters} {team.voters === 1 ? 'voto' : 'votos'}
          </Text>
        </View>
        <LineupPitch
          formation={lineup.formation}
          goalkeeper={team.goalkeeper}
          line={Array.from({ length: lineup.size }, (_, i) => resultLine[i] || null)}
          showVotes
        />
        <Text style={styles.pgAutoCloseText}>
          O número é quantos votos cada um teve. Empate decidido por gols, assistências e vitórias.
        </Text>
      </View>
    ) : null
  ) : null;

  const mvpColumn = (
    <>
      {isVotingOpen ? (
        <View style={styles.pgCard}>
          <View style={styles.pgHeadRow}>
            <Ionicons name="trophy-outline" size={18} color={colors.gold} />
            <Text style={styles.pgTitle}>Votação: MVP e seleção</Text>
            <Text style={styles.pgMeta}>
              {votesCast} de {eligibleCount} votaram
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${voteProgressPct}%` }]} />
          </View>
          {canVote && !ballotStarted ? <NotVotedBadge text="Você ainda não votou" /> : null}
          {canVote && ballotStarted && !ballotComplete ? (
            <NotVotedBadge text="Seu voto está incompleto: falta a seleção da pelada" />
          ) : null}
          {pendingBallot ? <PendingVoters people={pendingBallot} label="Faltam votar" /> : null}

          {ballotComplete && myMvpTarget ? (
            <>
              <View style={styles.pgMyVote}>
                <Avatar name={myMvpTarget.displayName} photoUrl={myMvpTarget.user?.photoUrl} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.pgMyVoteLabel}>Seu MVP</Text>
                  <Text style={styles.pgMyVoteName}>{myMvpTarget.displayName}</Text>
                </View>
              </View>
              {lineup?.myVote ? (
                <>
                  <Text style={styles.pgMyVoteLabel}>Sua seleção</Text>
                  <LineupPitch
                    formation={lineup.formation}
                    goalkeeper={slotOf(lineup.myVote.goalkeeperId)}
                    line={Array.from({ length: lineup.size }, (_, i) => slotOf(lineup.myVote!.lineIds[i]))}
                  />
                </>
              ) : null}
            </>
          ) : (
            <Text style={styles.pgText}>
              {canVoteLineup
                ? `São 2 passos: escolha o MVP e monte a seleção da pelada (1 goleiro e ${lineup?.size || 5} na linha). O voto só vale quando você terminar os dois.`
                : 'Escolha o MVP da pelada.'}{' '}
              Os votos ficam secretos até o organizador encerrar a votação; depois todos veem o resultado e em quem cada um votou.
            </Text>
          )}

          {pelada.votingClosesAt ? (
            <View style={styles.pgAutoClose}>
              <Ionicons name="time-outline" size={14} color={colors.textMuted} />
              <Text style={styles.pgAutoCloseText}>
                A votação fecha sozinha{' '}
                {new Date(pelada.votingClosesAt).toLocaleString('pt-BR', {
                  weekday: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                .
              </Text>
            </View>
          ) : null}

          <View style={styles.votingButtonsStack}>
            {canVote && (
              <TouchableOpacity
                style={ballotComplete ? styles.pgSecondaryBtn : styles.pgPrimaryBtn}
                onPress={startBallot}
                accessibilityRole="button"
                accessibilityLabel={ballotComplete ? 'Mudar meu voto' : ballotStarted ? 'Completar meu voto' : 'Votar'}
              >
                <Text style={ballotComplete ? styles.pgSecondaryText : styles.pgPrimaryText}>
                  {ballotComplete
                    ? 'Mudar meu voto'
                    : ballotStarted
                      ? 'Completar meu voto'
                      : canVoteLineup
                        ? 'Votar: MVP e seleção'
                        : 'Votar no MVP'}
                </Text>
              </TouchableOpacity>
            )}
            {canManage && (
              <TouchableOpacity
                style={ballotComplete ? styles.pgPrimaryBtn : styles.pgSecondaryBtn}
                disabled={actionLoading}
                onPress={handleCloseVoting}
                accessibilityRole="button"
                accessibilityLabel="Encerrar votação e revelar o MVP"
              >
                <Text style={ballotComplete ? styles.pgPrimaryText : styles.pgSecondaryText}>
                  Encerrar votação e revelar o MVP
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        <View style={[styles.pgCard, styles.pgMvpCard]}>
          {mvp ? (
            <>
              <View style={styles.pgMvpTop}>
                <View>
                  <Avatar
                    name={mvp.displayName}
                    photoUrl={photoOf(mvp.playerId)}
                    size={84}
                    borderColor={colors.gold}
                    borderWidth={3}
                  />
                  <View style={styles.pgCrown}>
                    <MaterialCommunityIcons name="crown" size={18} color="#1A1400" />
                  </View>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.pgMvpLabel}>MVP da pelada</Text>
                  <Text style={styles.pgMvpName}>{mvp.displayName}</Text>
                  <Text style={styles.pgMeta}>
                    {mvp.votes} {mvp.votes === 1 ? 'voto' : 'votos'}
                    {mvpPlayer ? ` · ${mvpPlayer.goals} G · ${mvpPlayer.assists} A · ${mvpPlayer.wins} V` : ''}
                  </Text>
                </View>
              </View>
              {pelada.mvpRanking.length > 1 ? (
                <View style={styles.pgPodium}>
                  {pelada.mvpRanking.slice(1, expandRankingList ? undefined : 3).map((entry, idx) => (
                    <View key={entry.playerId} style={styles.pgPodiumRow}>
                      <Text style={styles.pgPodiumPos}>{idx + 2}º</Text>
                      <Avatar name={entry.displayName} photoUrl={photoOf(entry.playerId)} size={28} />
                      <Text style={styles.pgPodiumName} numberOfLines={1}>
                        {entry.displayName}
                      </Text>
                      <Text style={styles.pgMeta}>
                        {entry.votes} {entry.votes === 1 ? 'voto' : 'votos'}
                      </Text>
                    </View>
                  ))}
                  {pelada.mvpRanking.length > 3 ? (
                    <TouchableOpacity onPress={() => setExpandRankingList((v) => !v)} accessibilityRole="button">
                      <Text style={styles.pgLink}>
                        {expandRankingList ? 'Mostrar menos' : `Ver todos os ${pelada.mvpRanking.length} votados`}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.pgText}>Ninguém votou nesta pelada.</Text>
          )}
          {canManage && (
            <TouchableOpacity onPress={handleReopenVoting} accessibilityRole="button">
              <Text style={styles.pgLink}>Reabrir votação</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {lineupCard}
      {!isVotingOpen && pelada.ballots && pelada.ballots.length > 0 && lineup ? (
        <BallotsCard ballots={pelada.ballots} formation={lineup.formation} />
      ) : null}
      {!isVotingOpen ? (
        <VotingRevealModal
          visible={revealOpen}
          mvp={mvp ? { name: mvp.displayName, photoUrl: mvpPlayer?.user?.photoUrl || null, votes: mvp.votes } : null}
          formation={lineup?.formation || [2, 1, 2]}
          goalkeeper={team?.goalkeeper || null}
          line={Array.from({ length: lineup?.size || 0 }, (_, i) => resultLine[i] || null)}
          hasTeam={Boolean(team && (team.goalkeeper || team.line.length > 0))}
          onClose={() => setRevealOpen(false)}
        />
      ) : null}
      <View style={styles.pgCard}>
        <View style={styles.pgHeadRow}>
          <Ionicons name="newspaper-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.pgTitle}>Resumo do dia</Text>
          <Text style={styles.pgMeta}>
            {pelada.matches.length} {pelada.matches.length === 1 ? 'partida' : 'partidas'} · {totalGoals}{' '}
            {totalGoals === 1 ? 'gol' : 'gols'}
          </Text>
        </View>
        <View style={styles.pgAwards}>
          {[
            { label: 'Artilheiro', players: artilheiro, value: artilheiro[0] ? `${artilheiro[0].goals} gols` : '' },
            { label: 'Garçom', players: garcom, value: garcom[0] ? `${garcom[0].assists} assist.` : '' },
            { label: 'Mais vitórias', players: vencedor, value: vencedor[0] ? `${vencedor[0].wins} vitórias` : '' },
          ].map((a) => (
            <View key={a.label} style={styles.pgAward}>
              <Text style={styles.pgAwardLabel}>
                {a.label}
                {a.players.length > 1 ? ' · empate' : ''}
              </Text>
              {a.players.length > 0 ? (
                <>
                  <View style={styles.pgAwardFaces}>
                    {a.players.slice(0, 3).map((p, i) => (
                      <View key={p.id} style={i > 0 ? styles.pgAwardFaceOverlap : undefined}>
                        <Avatar
                          name={p.displayName}
                          photoUrl={p.user?.photoUrl}
                          size={a.players.length > 1 ? 36 : 44}
                          borderColor={colors.surface}
                        />
                      </View>
                    ))}
                    {a.players.length > 3 ? (
                      <View style={[styles.pgAwardFaceOverlap, styles.pgAwardMore]}>
                        <Text style={styles.pgAwardMoreText}>+{a.players.length - 3}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.pgAwardName, { textAlign: 'center' }]} numberOfLines={2}>
                    {joinNames(a.players)}
                  </Text>
                  <Text style={styles.pgMeta}>
                    {a.value}
                    {a.players.length > 1 ? ' cada' : ''}
                  </Text>
                </>
              ) : (
                <Text style={styles.pgMeta}>—</Text>
              )}
            </View>
          ))}
        </View>

        {pelada.matches.length > 0 ? (
          <>
            <TouchableOpacity style={styles.accordionHeader} onPress={() => setExpandMatches((v) => !v)}>
              <Text style={styles.subLabel}>Placares</Text>
              <Text style={styles.accordionChevron}>{expandMatches ? '▴' : '▾'}</Text>
            </TouchableOpacity>
            {expandMatches &&
              pelada.matches.map((m, i) => (
                <View key={m.id} style={styles.pgScoreRow}>
                  <Text style={styles.pgScoreIdx}>{i + 1}</Text>
                  <Text style={[styles.pgScoreTeam, m.winner === m.teamAName && styles.pgScoreWinner]} numberOfLines={1}>
                    {m.teamAName.replace(/^time\s+/i, '')}
                  </Text>
                  <Text style={styles.pgScoreNum}>
                    {m.scoreA} – {m.scoreB}
                  </Text>
                  <Text
                    style={[styles.pgScoreTeam, { textAlign: 'right' }, m.winner === m.teamBName && styles.pgScoreWinner]}
                    numberOfLines={1}
                  >
                    {m.teamBName.replace(/^time\s+/i, '')}
                  </Text>
                </View>
              ))}
          </>
        ) : null}

        {canMakeSummaryImage() && !isVotingOpen ? (
          <TouchableOpacity
            style={[styles.pgShareBtn, styles.pgCardBtn]}
            onPress={() => setCardOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Gerar o card do dia em imagem"
          >
            <Ionicons name="image-outline" size={18} color={colors.textInverse} />
            <Text style={[styles.pgSecondaryText, { color: colors.textInverse }]}>Card do dia (imagem)</Text>
          </TouchableOpacity>
        ) : canMakeSummaryImage() ? (
          <View style={[styles.pgShareBtn, { opacity: 0.6 }]} accessibilityLabel="Card do dia disponível quando a votação encerrar">
            <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
            <Text style={[styles.pgSecondaryText, { color: colors.textMuted }]}>Card do dia libera quando a votação encerrar</Text>
          </View>
        ) : null}
        <TouchableOpacity
          style={styles.pgShareBtn}
          onPress={handleSharePostGameWhatsApp}
          accessibilityRole="button"
          accessibilityLabel="Mandar a resenha no WhatsApp"
        >
          <Ionicons name="logo-whatsapp" size={18} color="#25D366" />
          <Text style={styles.pgSecondaryText}>Mandar a resenha em texto</Text>
        </TouchableOpacity>
        <SummaryCardModal
          visible={cardOpen}
          summary={daySummary}
          shareText={`Resumo da ${pelada.title} no INFUT`}
          onClose={closeCard}
        />
      </View>
    </>
  );

  const statsAndManageColumn = (
    <>
      <View style={styles.pgCard}>
        <View style={styles.pgHeadRow}>
          <Ionicons name="stats-chart-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.pgTitle}>Destaques</Text>
        </View>
        {sortedStats.filter((p) => p.goals || p.assists || p.wins).length === 0 ? (
          <Text style={styles.pgText}>Nenhuma estatística registrada.</Text>
        ) : (
          <>
            {displayedStats.map((player, idx) => (
              <View key={player.id} style={styles.pgStatRow}>
                <Text style={styles.pgPodiumPos}>{idx + 1}</Text>
                <Avatar name={player.displayName} photoUrl={player.user?.photoUrl} size={32} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.pgPodiumName} numberOfLines={1}>
                    {player.displayName}
                    {player.attendanceStatus === 'NO_SHOW' ? ' · faltou' : ''}
                  </Text>
                  <Text style={styles.pgMeta}>
                    {player.goals} G · {player.assists} A · {player.wins} V
                    {player.ownGoals ? ` · ${player.ownGoals} contra` : ''}
                  </Text>
                </View>
              </View>
            ))}
            {sortedStats.length > 5 && (
              <TouchableOpacity onPress={() => setShowAllStats((v) => !v)} accessibilityRole="button">
                <Text style={styles.pgLink}>
                  {showAllStats ? 'Mostrar só os 5 primeiros' : `Ver todos os ${sortedStats.length}`}
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {canManage && (
        <View style={styles.pgCard}>
          <View style={styles.pgHeadRow}>
            <Ionicons name="options-outline" size={18} color={colors.textSecondary} />
            <Text style={styles.pgTitle}>Organizador</Text>
          </View>
          <TouchableOpacity
            style={styles.pgPrimaryBtn}
            disabled={actionLoading}
            onPress={handleStartNextCycle}
            accessibilityRole="button"
            accessibilityLabel="Abrir a próxima edição em 7 dias"
          >
            <Text style={styles.pgPrimaryText}>Abrir a próxima edição (+7 dias)</Text>
          </TouchableOpacity>
          <Text style={styles.pgText}>
            Mantém o código #{pelada.inviteCode}, os membros e as regras. Esta edição fica no histórico.
          </Text>
          <View style={styles.pgOrgRow}>
            <TouchableOpacity style={styles.pgSecondaryBtnSm} onPress={() => setShowAbsenceModal(true)} accessibilityRole="button">
              <Text style={styles.pgSecondaryText}>
                Faltas{noShowCount > 0 ? ` (${noShowCount})` : ''}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pgSecondaryBtnSm}
              disabled={actionLoading}
              onPress={handleReopenLive}
              accessibilityRole="button"
            >
              <Text style={styles.pgSecondaryText}>Reabrir ao vivo</Text>
            </TouchableOpacity>
          </View>
          {pelada.myRole === 'ORGANIZER' && isVotingOpen ? (
            <TouchableOpacity
              style={[styles.pgSecondaryBtnSm, { flex: 0, flexDirection: 'row', gap: 6 }]}
              disabled={actionLoading}
              onPress={() => setShowAddVoter(true)}
              accessibilityRole="button"
              accessibilityLabel="Incluir pessoa na votação"
            >
              <Ionicons name="person-add-outline" size={16} color={colors.textPrimary} />
              <Text style={styles.pgSecondaryText}>Incluir pessoa na votação</Text>
            </TouchableOpacity>
          ) : null}
          {pelada.myRole === 'ORGANIZER' ? (
            <TouchableOpacity
              style={[styles.pgSecondaryBtnSm, { flex: 0, flexDirection: 'row', gap: 6 }]}
              disabled={actionLoading}
              onPress={() => setShowStatsSheet(true)}
              accessibilityRole="button"
              accessibilityLabel="Editar súmula: gols e assistências"
            >
              <Ionicons name="create-outline" size={16} color={colors.textPrimary} />
              <Text style={styles.pgSecondaryText}>Editar súmula (gols e assistências)</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </>
  );

  return (
    <View style={styles.container}>
      <View style={styles.topBarWrapper}>
        <View
          style={[
            styles.topBar,
            {
              maxWidth: containerMaxWidth + pagePadding * 2,
              paddingHorizontal: pagePadding,
              paddingTop: topSpace,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.pgBackBtn}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a pelada"
          >
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.pgTopTitle} numberOfLines={1}>
              {pelada.title} · {String(new Date(pelada.dateTime).getDate()).padStart(2, '0')}/
              {String(new Date(pelada.dateTime).getMonth() + 1).padStart(2, '0')}
            </Text>
            <Text style={styles.pgMeta} numberOfLines={1}>{isVotingOpen ? 'Pós-jogo · votação aberta' : 'Pós-jogo · resultado publicado'}</Text>
          </View>
        </View>
        <View style={{ width: '100%', alignSelf: 'center', maxWidth: containerMaxWidth + pagePadding * 2, paddingHorizontal: pagePadding, paddingBottom: spacing.sm }}>
          <LifecycleStepper status="FINISHED" />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: pagePadding }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadPelada();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={[styles.pageContainer, { maxWidth: containerMaxWidth }]}>
          {isDesktop ? (
            <View style={styles.desktopColumns}>
              <View style={styles.desktopLeftCol}>{mvpColumn}</View>
              <View style={styles.desktopRightCol}>{statsAndManageColumn}</View>
            </View>
          ) : (
            <>
              {mvpColumn}
              {statsAndManageColumn}
            </>
          )}
        </View>
      </ScrollView>

      {/* POP-UP MODAL: VOTAÇÃO DE MVP */}
      <Modal
        visible={showVoteModal}
        animationType="fade"
        transparent
        onRequestClose={() => setShowVoteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepEyebrow}>{canVoteLineup ? 'PASSO 1 DE 2 · ' : ''}ESCOLHA O CRAQUE DA RODADA</Text>
                <Text style={styles.modalTitle}>Quem foi o MVP da pelada?</Text>
                {canVoteLineup ? (
                  <Text style={styles.statsLabel}>Depois você monta a seleção. O voto só é enviado no fim.</Text>
                ) : null}
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowVoteModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Fechar votação de MVP"
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.modalSearchInput}
              placeholder="Buscar jogador por nome ou posição..."
              placeholderTextColor={colors.textMuted}
              value={voteSearch}
              onChangeText={setVoteSearch}
            />

            <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
              {filteredVoteCandidates.length === 0 ? (
                <Text style={styles.emptyText}>Nenhum jogador encontrado.</Text>
              ) : (
                filteredVoteCandidates.map((player) => {
                  const isSelected = (ballotMvpId ?? pelada.myPlayer?.votedMvpForId) === player.id;
                  return (
                    <View key={player.id} style={styles.modalRow}>
                      <View style={{ flex: 1, minWidth: 120 }}>
                        <Text style={styles.playerName} numberOfLines={1}>
                          {player.displayName}
                          {player.isGoalkeeper ? ' (GOL)' : ''}
                        </Text>
                        <Text style={styles.statsLabel}>
                          {player.position ? `${player.position} • ` : ''}
                          {player.goals}G • {player.assists}A • {player.wins}V
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.voteBtn, isSelected && styles.voteBtnActive]}
                        disabled={actionLoading || lineupSaving}
                        onPress={() => pickMvp(player.id)}
                      >
                        <Text
                          style={[
                            styles.voteBtnText,
                            isSelected && { color: colors.textInverse },
                          ]}
                        >
                          {isSelected ? 'Escolhido ✓' : canVoteLineup ? 'Escolher' : 'Votar MVP'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* PASSO 2: selecao da pelada; enviar aqui manda o voto completo */}
      {lineup && isVotingOpen ? (
        <LineupVoteModal
          visible={lineupOpen}
          formation={lineup.formation}
          candidates={lineupCandidates}
          initial={lineup.myVote}
          saving={lineupSaving}
          stepLabel="PASSO 2 DE 2"
          submitLabel="Enviar meu voto"
          onClose={() => {
            setLineupOpen(false);
            setBallotMvpId(null);
          }}
          onSubmit={handleSubmitLineup}
        />
      ) : null}

      {/* ORGANIZADOR: incluir na votacao quem jogou e nao estava na lista */}
      {pelada.myRole === 'ORGANIZER' && isVotingOpen ? (
        <Modal visible={showAddVoter} animationType="fade" transparent onRequestClose={() => setShowAddVoter(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepEyebrow}>SÓ O ORGANIZADOR</Text>
                  <Text style={styles.modalTitle}>Incluir na votação</Text>
                  <Text style={styles.statsLabel}>
                    Quem jogou mas não estava na lista. A pessoa entra como presente: pode votar (se tiver conta) e receber voto.
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setShowAddVoter(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar"
                >
                  <Ionicons name="close" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <TextInput
                  style={[styles.modalSearchInput, { flex: 1, marginBottom: 0 }]}
                  placeholder="Nome de um convidado"
                  placeholderTextColor={colors.textMuted}
                  value={newGuestName}
                  onChangeText={setNewGuestName}
                  maxLength={40}
                />
                <TouchableOpacity
                  style={[styles.voteBtn, { alignSelf: 'stretch', justifyContent: 'center' }]}
                  disabled={actionLoading || newGuestName.trim().length < 2}
                  onPress={() =>
                    runAction(async () => {
                      const updated = await addVotingParticipant(pelada.id, { guestName: newGuestName.trim() });
                      setNewGuestName('');
                      return updated;
                    }, 'Convidado incluído na votação.')
                  }
                  accessibilityRole="button"
                >
                  <Text style={styles.voteBtnText}>Incluir</Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.pgMyVoteLabel, { marginTop: spacing.md }]}>Membros fora da votação</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
                {pelada.players.filter((p) => !eligibleForVoting.some((e) => e.id === p.id)).length === 0 ? (
                  <Text style={styles.emptyText}>Todos os membros já estão na votação.</Text>
                ) : (
                  pelada.players
                    .filter((p) => !eligibleForVoting.some((e) => e.id === p.id))
                    .sort((a, b) => a.displayName.localeCompare(b.displayName))
                    .map((p) => (
                      <View key={p.id} style={styles.modalRow}>
                        <Avatar name={p.displayName} photoUrl={p.user?.photoUrl} size={32} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.playerName} numberOfLines={1}>
                            {p.displayName}
                          </Text>
                          <Text style={styles.statsLabel}>
                            {p.status === 'CONFIRMED'
                              ? p.attendanceStatus === 'NO_SHOW'
                                ? 'Marcado como falta'
                                : 'Confirmado, fora da chamada'
                              : p.status === 'WAITLIST'
                                ? 'Estava na espera'
                                : p.status === 'DECLINED'
                                  ? 'Marcou que não ia'
                                  : 'Não respondeu'}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.voteBtn}
                          disabled={actionLoading}
                          onPress={() =>
                            runAction(
                              () => addVotingParticipant(pelada.id, { playerId: p.id }),
                              `${p.displayName} incluído na votação.`
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Incluir ${p.displayName} na votação`}
                        >
                          <Text style={styles.voteBtnText}>Incluir</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}

      {/* SUMULA: organizador corrige gols e assistencias depois de encerrar */}
      {pelada.myRole === 'ORGANIZER' && showStatsSheet ? (
        <StatsSheetModal
          visible
          players={allConfirmed.filter(
            (p) =>
              p.attendanceStatus === 'PRESENT' ||
              p.attendanceStatus === 'INJURED' ||
              p.goals > 0 ||
              p.assists > 0 ||
              (p.ownGoals || 0) > 0
          )}
          teams={pelada.teams || []}
          colorOf={(name) => getTeamColor(pelada.gameConfig, name)}
          photoById={Object.fromEntries(pelada.players.map((p) => [p.id, p.user?.photoUrl]))}
          teamPhotos={pelada.gameConfig?.teamPhotos || {}}
          busy={actionLoading}
          onChange={(player, goals, assists, ownGoals) =>
            runAction(() => updatePlayerStats(pelada.id, player.id, { goals, assists, ownGoals }))
          }
          onClose={() => setShowStatsSheet(false)}
        />
      ) : null}

      {/* POP-UP MODAL: CONTROLE DE FALTAS */}
      {canManage && (
        <Modal
          visible={showAbsenceModal}
          animationType="fade"
          transparent
          onRequestClose={() => setShowAbsenceModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepEyebrow}>ORGANIZADOR</Text>
                  <Text style={styles.modalTitle}>Controle de Faltas</Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setShowAbsenceModal(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Fechar controle de faltas"
                >
                  <Ionicons name="close" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
                {allConfirmed.map((player) => {
                  const isNoShow = player.attendanceStatus === 'NO_SHOW';
                  return (
                    <View key={player.id} style={styles.modalRow}>
                      <View style={{ flex: 1, minWidth: 120 }}>
                        <Text style={styles.playerName} numberOfLines={1}>
                          {player.displayName}
                        </Text>
                        <Text
                          style={[
                            styles.absenceSub,
                            { color: isNoShow ? colors.error : colors.success },
                          ]}
                        >
                          {isNoShow
                            ? 'Marcado como falta'
                            : player.attendanceStatus === 'INJURED'
                            ? 'Compareceu (saiu por lesão)'
                            : 'Compareceu'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.absenceBtn, isNoShow && styles.absenceBtnActive]}
                        disabled={actionLoading}
                        onPress={() =>
                          runAction(() =>
                            updatePlayerCheckin(pelada.id, player.id, {
                              attendanceStatus: isNoShow ? 'PRESENT' : 'NO_SHOW',
                            })
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.absenceBtnText,
                            isNoShow && { color: colors.error },
                          ]}
                        >
                          {isNoShow ? 'Desmarcar' : 'Faltou'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  pgBackBtn: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  pgCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  pgMvpCard: { borderColor: colors.goldBorder },
  pgHeadRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pgTitle: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.lg - 1, fontWeight: '800' },
  pgMeta: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
  pgText: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 20 },
  pgLink: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, textDecorationLine: 'underline', marginTop: 2 },
  pgMyVote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    padding: spacing.sm + 2,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
  },
  pgMyVoteLabel: { color: colors.textMuted, fontSize: fonts.sizes.xs },
  pgMyVoteName: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '700' },
  pgPrimaryBtn: {
    minHeight: 50,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  pgPrimaryText: { color: colors.textInverse, fontSize: fonts.sizes.md, fontWeight: '800' },
  pgSecondaryBtn: {
    minHeight: 50,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  pgSecondaryBtnSm: {
    flex: 1,
    minHeight: 44,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pgSecondaryText: { color: colors.textPrimary, fontSize: fonts.sizes.sm + 1, fontWeight: '700' },
  pgCardBtn: { backgroundColor: colors.primary, borderColor: colors.primary },
  pgAutoClose: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  pgAutoCloseText: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1 },
  pgOrgRow: { flexDirection: 'row', gap: spacing.sm },
  pgMvpTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pgCrown: {
    position: 'absolute',
    top: -10,
    right: -6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pgMvpLabel: { color: colors.gold, fontSize: fonts.sizes.xs + 1, fontWeight: '700' },
  pgMvpName: { color: colors.textPrimary, fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  pgPodium: { gap: 6, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderLight },
  pgPodiumRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36 },
  pgPodiumPos: { width: 22, color: colors.textMuted, fontWeight: '800', fontSize: fonts.sizes.sm, textAlign: 'center' },
  pgPodiumName: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.sm + 1, fontWeight: '600' },
  pgAwards: { flexDirection: 'row', gap: spacing.sm },
  pgAward: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
  },
  pgAwardLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700', marginBottom: 2 },
  pgAwardFaces: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pgAwardFaceOverlap: { marginLeft: -10 },
  pgAwardMore: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  pgAwardMoreText: { color: colors.textPrimary, fontSize: 12, fontWeight: '800' },
  pgAwardName: { color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '700' },
  pgScoreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  pgScoreIdx: { width: 18, color: colors.textMuted, fontSize: fonts.sizes.xs, fontWeight: '700' },
  pgScoreTeam: { flex: 1, color: colors.textSecondary, fontSize: fonts.sizes.sm },
  pgScoreWinner: { color: colors.textPrimary, fontWeight: '700' },
  pgScoreNum: {
    color: colors.textPrimary,
    fontFamily: fonts.display,
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    minWidth: 52,
    textAlign: 'center',
  },
  pgStatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  pgShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    marginTop: spacing.xs,
  },
  container: { flex: 1, backgroundColor: colors.background },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: spacing.lg,
  },
  stateCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    textAlign: 'center',
  },
  backPillBtn: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 4,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    minHeight: 44,
    justifyContent: 'center',
  },
  topBarWrapper: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pgTopTitle: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
  topBar: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  backBtn: {
    paddingVertical: spacing.sm,
    paddingRight: spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  backBtnText: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '700' },
  topTitle: {
    flex: 1,
    minWidth: 120,
    color: colors.textPrimary,
    fontSize: fonts.sizes.md,
    fontWeight: '800',
    textAlign: 'center',
  },
  finishedPill: {
    backgroundColor: colors.successSoft,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 3,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.success,
  },
  finishedPillText: {
    color: colors.success,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
  },
  scrollContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  pageContainer: {
    width: '100%',
    alignSelf: 'center',
  },
  stepBannerCard: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md + 2,
    marginBottom: spacing.md,
    gap: spacing.xs + 2,
    ...shadows.card,
  },
  stepTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepEyebrow: {
    color: colors.textMuted,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  voteProgressCount: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  stepTitle: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xl,
    fontWeight: '800',
  },
  stepSubtitle: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs + 1,
    lineHeight: 19,
  },
  progressTrack: {
    height: 6,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.full,
    overflow: 'hidden',
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.full,
  },
  votingButtonsStack: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  primaryActionBtn: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 5,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  primaryActionBtnText: {
    color: colors.textInverse,
    fontSize: fonts.sizes.sm,
    fontWeight: '800',
    textAlign: 'center',
  },
  secondaryActionBtn: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  secondaryActionBtnText: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  desktopColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.lg,
  },
  desktopLeftCol: {
    flex: 1,
    minWidth: 0,
  },
  desktopRightCol: {
    flex: 1,
    minWidth: 0,
  },
  sectionCard: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    padding: spacing.md + 2,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: fonts.sizes.md,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  sectionTitleNoMargin: {
    fontSize: fonts.sizes.md,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs + 1,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  helperTextNoMargin: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    marginTop: 2,
  },
  subLabel: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs + 1,
    fontWeight: '700',
    marginBottom: spacing.xs + 2,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: fonts.sizes.sm,
    fontStyle: 'italic',
  },
  winnersHighlightCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    padding: spacing.md + 2,
    marginBottom: spacing.md,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  winnersEyebrow: {
    color: colors.gold,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  winnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  winnerBadge: {
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldSoft,
    minWidth: 54,
    alignItems: 'center',
  },
  winnerBadgeText: {
    color: colors.gold,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
  },
  winnerName: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.lg,
    fontWeight: '800',
  },
  winnerVotes: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    fontWeight: '600',
  },
  rankListBox: {
    marginTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rankRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  rankName: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
  },
  rankVotes: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs + 1,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  accordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  accordionChevron: {
    color: colors.textMuted,
    fontSize: fonts.sizes.md,
    fontWeight: '800',
  },
  accordionSubBtn: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  accordionSubBtnText: {
    color: colors.primary,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
  },
  compactOpenBtn: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  compactOpenBtnText: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
  },
  matchesSummaryBox: {
    marginBottom: spacing.xs,
  },
  matchHistoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs + 4,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: spacing.sm,
  },
  matchScoreText: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '600',
  },
  winnerPill: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  matchWinnerText: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
  },
  statLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: spacing.xs + 4,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  statRankNum: {
    width: 26,
    color: colors.textMuted,
    fontSize: fonts.sizes.sm,
    fontWeight: '800',
  },
  playerName: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
  },
  statsLabel: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  reopenBtn: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 3,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginBottom: spacing.md,
  },
  reopenBtnText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    fontWeight: '700',
  },
  whatsappShareBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  whatsappShareBtnText: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs + 1,
    fontWeight: '700',
    textAlign: 'center',
  },
  nextCycleBtn: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm + 5,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  nextCycleBtnText: {
    color: colors.textInverse,
    fontSize: fonts.sizes.sm,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    maxHeight: '88%',
    overflow: 'hidden',
    ...shadows.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.lg,
    fontWeight: '800',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.md,
    fontWeight: '700',
  },
  modalSearchInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: fonts.sizes.sm,
    marginBottom: spacing.sm + 2,
  },
  modalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: spacing.sm,
  },
  voteBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  voteBtnActive: {
    backgroundColor: colors.primary,
  },
  voteBtnText: {
    color: colors.primary,
    fontSize: fonts.sizes.xs + 1,
    fontWeight: '800',
  },
  absenceSub: {
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
    marginTop: 2,
  },
  absenceBtn: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    minHeight: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  absenceBtnActive: {
    borderColor: colors.error,
    backgroundColor: colors.errorSoft,
  },
  absenceBtnText: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
  },
}));
