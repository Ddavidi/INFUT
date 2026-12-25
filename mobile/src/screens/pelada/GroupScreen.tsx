// Grupo (ex.: INFUT): reune todas as peladas do grupo. Aqui ficam a pelada da vez,
// o historico e o ranking geral desde a criacao. Presenca, lista e pagamento ficam
// dentro de cada pelada.
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { AppStackParamList } from '../../navigation';
import { getPeladaById } from '../../services/peladaService';
import { Pelada, PeladaPastEdition } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { showMessage } from '../../utils/alerts';
import { useResponsive } from '../../hooks/useResponsive';
import { useAuth } from '../../hooks/useAuth';
import { UnderlineTabs } from '../../components/ui/UnderlineTabs';
import { PeladaRankingPanel } from '../../components/pelada/PeladaRankingPanel';
import { buildInviteUrl, shareOrCopyText } from '../../utils/inviteLink';
import {
  dayOfMonth,
  getMyStatusChip,
  getNextAction,
  getRowChip,
  StatusChip,
  timeHHMM,
  weekdayShort,
} from '../../utils/peladaState';
import { PulseDot } from '../../components/ui/Motion';
import { usePeladaLiveSync } from '../../hooks/usePeladaLiveSync';

type Props = NativeStackScreenProps<AppStackParamList, 'Group'>;
type GroupTab = 'peladas' | 'ranking';

function Chip({ chip }: { chip: StatusChip }) {
  return (
    <View style={[styles.chip, { backgroundColor: chip.bg }]}>
      <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
    </View>
  );
}

function dateLabel(iso: string) {
  const d = new Date(iso);
  const wd = weekdayShort(iso);
  return `${wd.charAt(0)}${wd.slice(1).toLowerCase()}, ${dayOfMonth(iso)}/${String(d.getMonth() + 1).padStart(2, '0')} · ${timeHHMM(iso)}`;
}

function pastChip(e: PeladaPastEdition): StatusChip {
  if (e.status === 'FINISHED' && e.votingStatus !== 'CLOSED') {
    return { label: 'Votação aberta', color: colors.gold, bg: colors.goldSoft };
  }
  if (e.status !== 'FINISHED') return { label: 'Não encerrada', color: colors.textSecondary, bg: colors.surfaceLight };
  return { label: 'Encerrada', color: colors.textSecondary, bg: colors.surfaceLight };
}

export function GroupScreen({ navigation, route }: Props) {
  const { containerMaxWidth, pagePadding, topSpace, isDesktop } = useResponsive();
  const { user } = useAuth();
  const [peladaId, setPeladaId] = useState(route.params.peladaId);
  const [pelada, setPelada] = useState<Pelada | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<GroupTab>('peladas');
  // 'network' = sem resposta (internet fraca); 'missing' = o grupo nao existe ou voce nao participa
  const [loadError, setLoadError] = useState<'network' | 'missing' | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      let data = await getPeladaById(peladaId);
      // o grupo sempre mostra a pelada mais nova como a da vez
      if (data.isLatestEdition === false && data.activeEditionId && data.activeEditionId !== data.id) {
        data = await getPeladaById(data.activeEditionId);
        setPeladaId(data.id);
      }
      setPelada(data);
    } catch (error: any) {
      const status = error.response?.status;
      if (status === 404 || status === 403) {
        setLoadError('missing');
        showMessage('Grupo', error.response?.data?.error || 'Não foi possível abrir o grupo');
      } else {
        // sem resposta ou erro passageiro: mantem o que ja estava na tela e oferece tentar de novo
        setLoadError('network');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [peladaId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // tempo real: gol, presenca ou votacao na pelada da vez atualizam o grupo (e o ranking) sozinhos
  const silentReload = useCallback(async () => {
    try {
      setPelada(await getPeladaById(peladaId));
    } catch {
      // tenta de novo no proximo ciclo
    }
  }, [peladaId]);
  usePeladaLiveSync(peladaId, {
    currentVersion: pelada?.syncVersion,
    reload: silentReload,
    intervalMs: pelada?.status === 'IN_PROGRESS' ? 2000 : 3000,
    adaptive: pelada?.status !== 'IN_PROGRESS',
  });

  // sem internet: tenta de novo sozinho a cada 8s enquanto a tela estiver aberta
  useEffect(() => {
    if (loadError !== 'network' || pelada) return;
    const t = setTimeout(() => {
      setLoading(true);
      load();
    }, 8000);
    return () => clearTimeout(t);
  }, [loadError, pelada, load]);

  if (loading && !pelada) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.muted}>Carregando o grupo… com internet fraca pode demorar um pouco.</Text>
      </View>
    );
  }
  if (!pelada) {
    return (
      <View style={styles.centered}>
        <Ionicons
          name={loadError === 'missing' ? 'alert-circle-outline' : 'cloud-offline-outline'}
          size={32}
          color={colors.textMuted}
        />
        <Text style={[styles.muted, { textAlign: 'center', maxWidth: 320 }]}>
          {loadError === 'missing'
            ? 'Grupo não encontrado ou você não participa dele.'
            : 'Não consegui carregar o grupo. Parece que a internet está fraca; vou tentar de novo sozinho.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {loadError !== 'missing' ? (
            <TouchableOpacity
              onPress={() => {
                setLoading(true);
                load();
              }}
              style={[styles.secondaryBtn, styles.stateBtn]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryBtnText}>Tentar de novo</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.secondaryBtn, styles.stateBtn]} accessibilityRole="button">
            <Text style={styles.secondaryBtnText}>Voltar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const canManage = pelada.myRole === 'ORGANIZER' || pelada.myRole === 'CO_ORGANIZER';
  const membersCount = pelada.players.filter((p) => p.userId || p.guestName).length;
  const past = [...(pelada.pastEditions || [])].sort(
    (a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime()
  );
  const action = getNextAction(pelada);
  const isLive = pelada.status === 'IN_PROGRESS';
  const currentLabel = isLive
    ? 'Acontecendo agora'
    : pelada.status === 'FINISHED'
      ? pelada.votingStatus === 'CLOSED'
        ? 'Última pelada'
        : 'Votação do MVP aberta'
      : 'Próxima pelada';

  function openPelada(id: string) {
    navigation.push('PeladaDetails', { peladaId: id });
  }

  function runAction() {
    if (!pelada) return;
    switch (action.kind) {
      case 'LIVE':
        navigation.navigate('LivePelada', { peladaId: pelada.id });
        return;
      case 'VOTE':
      case 'RESULT':
        navigation.navigate('PostGame', { peladaId: pelada.id });
        return;
      default:
        openPelada(pelada.id);
    }
  }

  async function shareInvite() {
    if (!pelada) return;
    const url = buildInviteUrl(pelada.inviteCode);
    await shareOrCopyText(
      'Convite copiado!',
      `⚽ Entre no grupo *${pelada.title}* no INFUT\n🔗 ${url}\nOu digite o código no app: *${pelada.inviteCode}*`,
      'Texto do convite copiado para colar no WhatsApp.'
    );
  }

  const currentCard = (
    <TouchableOpacity
      style={[styles.card, isLive && { borderColor: colors.error }]}
      onPress={() => openPelada(pelada.id)}
      accessibilityRole="button"
      accessibilityLabel={`${currentLabel}: ${dateLabel(pelada.dateTime)}. Abrir`}
    >
      <View style={styles.cardTopRow}>
        <View style={styles.labelRow}>
          {isLive ? <PulseDot color={colors.error} size={7} /> : null}
          <Text style={[styles.eyebrow, isLive && { color: colors.error }]}>{currentLabel}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
      <Text style={styles.currentDate}>{dateLabel(pelada.dateTime)}</Text>
      <Text style={styles.muted} numberOfLines={1}>
        {pelada.location}
      </Text>
      <View style={styles.chipsRow}>
        {pelada.status === 'OPEN' ? <Chip chip={getMyStatusChip(pelada)} /> : <Chip chip={getRowChip(pelada)} />}
        {pelada.status === 'OPEN' && pelada.maxPlayers ? (
          <Chip
            chip={{
              label: `${pelada.confirmedFieldCount}/${pelada.maxPlayers} na linha`,
              color: colors.textSecondary,
              bg: colors.surfaceLight,
            }}
          />
        ) : null}
      </View>
      {action.kind !== 'OPEN' ? (
        <TouchableOpacity
          style={[styles.primaryBtn, isLive && { backgroundColor: colors.error }]}
          onPress={runAction}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <Text style={[styles.primaryBtnText, isLive && { color: '#FFFFFF' }]}>{action.label}</Text>
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );

  const historyCard = (
    <View style={styles.card}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardTitle}>Peladas anteriores</Text>
        <Text style={styles.muted}>{past.length}</Text>
      </View>
      {past.length === 0 ? (
        <Text style={styles.muted}>As peladas que já aconteceram aparecem aqui.</Text>
      ) : (
        past.map((e, i) => {
          const mvp = e.votingStatus === 'CLOSED' ? e.mvpWinner || e.mvp : null;
          return (
            <TouchableOpacity
              key={e.id}
              style={[styles.row, i < past.length - 1 && styles.rowDivider]}
              onPress={() =>
                e.status === 'FINISHED' ? navigation.push('PostGame', { peladaId: e.id }) : openPelada(e.id)
              }
              accessibilityRole="button"
              accessibilityLabel={`Pelada de ${dateLabel(e.dateTime)}`}
            >
              <View style={styles.dateBlock}>
                <Text style={styles.dateWeekday}>{weekdayShort(e.dateTime)}</Text>
                <Text style={styles.dateDay}>{dayOfMonth(e.dateTime)}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {dateLabel(e.dateTime)}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {e.matchesCount} {e.matchesCount === 1 ? 'partida' : 'partidas'} · {e.confirmedCount} presentes
                </Text>
                {mvp ? (
                  <View style={styles.labelRow}>
                    <Ionicons name="trophy" size={12} color={colors.gold} />
                    <Text style={styles.rowSub} numberOfLines={1}>
                      MVP: {mvp.displayName}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Chip chip={pastChip(e)} />
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );

  const infoCard = (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Sobre o grupo</Text>
      <View style={styles.infoLine}>
        <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
        <Text style={styles.infoText}>{membersCount} membros</Text>
      </View>
      <View style={styles.infoLine}>
        <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
        <Text style={styles.infoText}>{(pelada.pastEditions?.length || 0) + 1} peladas desde a criação</Text>
      </View>
      <View style={styles.infoLine}>
        <Ionicons name="location-outline" size={16} color={colors.textSecondary} />
        <Text style={styles.infoText} numberOfLines={1}>
          {pelada.location}
        </Text>
      </View>
      <View style={styles.btnRow}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={shareInvite} accessibilityRole="button">
          <Ionicons name="share-social-outline" size={16} color={colors.textPrimary} />
          <Text style={styles.secondaryBtnText}>Convidar</Text>
        </TouchableOpacity>
        {canManage ? (
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('ManageMembers', { peladaId: pelada.id })}
            accessibilityRole="button"
          >
            <Ionicons name="people-outline" size={16} color={colors.textPrimary} />
            <Text style={styles.secondaryBtnText}>Membros</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.topArea}>
        <View style={[styles.topInner, { maxWidth: containerMaxWidth + pagePadding * 2, paddingHorizontal: pagePadding, paddingTop: topSpace }]}>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
            >
              <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {pelada.title}
              </Text>
              <Text style={styles.topSub} numberOfLines={1}>
                Grupo · {pelada.sport} · {membersCount} membros · #{pelada.inviteCode}
              </Text>
            </View>
          </View>
        </View>
        <View style={[styles.topInner, { maxWidth: containerMaxWidth + pagePadding * 2, paddingHorizontal: Math.max(0, pagePadding - spacing.sm) }]}>
          <UnderlineTabs<GroupTab>
            tabs={[
              { key: 'peladas', label: 'Peladas' },
              { key: 'ranking', label: 'Ranking geral' },
            ]}
            active={tab}
            onChange={setTab}
            accessibilityLabel="Seções do grupo"
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingHorizontal: pagePadding }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={[styles.page, { maxWidth: containerMaxWidth }]}>
          {tab === 'peladas' ? (
            isDesktop ? (
              <View style={styles.columns}>
                <View style={styles.colMain}>
                  {currentCard}
                  {historyCard}
                </View>
                <View style={styles.colSide}>{infoCard}</View>
              </View>
            ) : (
              <>
                {currentCard}
                {historyCard}
                {infoCard}
              </>
            )
          ) : (
            <PeladaRankingPanel pelada={pelada} currentUserId={user?.id} scopes={['series', 'season']} />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      backgroundColor: colors.background,
    },
    topArea: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
    topInner: { width: '100%', alignSelf: 'center' },
    topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },
    backBtn: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
    topTitle: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    topSub: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    scroll: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.xxl },
    page: { width: '100%', gap: spacing.md },
    columns: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
    colMain: { flex: 3, gap: spacing.md },
    colSide: { flex: 2, gap: spacing.md },
    card: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      gap: spacing.sm,
    },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardTitle: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    eyebrow: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, fontWeight: '700' },
    currentDate: { color: colors.textPrimary, fontSize: 20, fontWeight: '800' },
    muted: { color: colors.textMuted, fontSize: fonts.sizes.sm },
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full },
    chipText: { fontSize: 11, fontWeight: '700' },
    primaryBtn: {
      marginTop: spacing.xs,
      minHeight: 46,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md },
    secondaryBtn: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceLight,
      flexDirection: 'row',
      gap: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
    stateBtn: { flex: 0, flexGrow: 0, minWidth: 140, paddingHorizontal: spacing.lg },
    btnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
    infoLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    infoText: { flex: 1, color: colors.textSecondary, fontSize: fonts.sizes.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, paddingVertical: spacing.sm },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
    dateBlock: { width: 40, alignItems: 'center' },
    dateWeekday: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
    dateDay: { color: colors.textPrimary, fontSize: 18, fontWeight: '800', fontFamily: fonts.display },
    rowTitle: { color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '600' },
    rowSub: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
  })
);
