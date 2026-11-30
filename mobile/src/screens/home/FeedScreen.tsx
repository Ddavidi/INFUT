// Inicio — sua proxima pelada em destaque (com a acao do momento) e a lista das suas peladas
import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { listPeladas, joinPeladaByCode } from '../../services/peladaService';
import { Pelada } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { showMessage } from '../../utils/alerts';
import { maskInviteCode } from '../../utils/masks';
import { clearInviteCodeFromUrl, getInviteCodeFromUrl } from '../../utils/inviteLink';
import { copyPixKey, copyPixPayload } from '../../utils/clipboard';
import { buildPeladaPix } from '../../utils/pixBrCode';
import {
  dayOfMonth,
  getMyPaymentChip,
  getMyStatusChip,
  getNextAction,
  getRowChip,
  pickFeaturedPelada,
  relativeDay,
  sortPeladasForList,
  StatusChip,
  timeHHMM,
  weekdayShort,
} from '../../utils/peladaState';
import { useResponsive } from '../../hooks/useResponsive';
import { useAuth } from '../../hooks/useAuth';
import { useUnreadNotifications } from '../../hooks/useUnreadNotifications';
import { refreshWebPushSubscription, takePeladaLinkFromUrl } from '../../utils/webPush';
import { FadeInView, ScalePressable, PulseDot } from '../../components/ui/Motion';

type Props = {
  navigation: NativeStackNavigationProp<any>;
};

function Chip({ chip }: { chip: StatusChip }) {
  return (
    <View style={[styles.chip, { backgroundColor: chip.bg }]}>
      <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
    </View>
  );
}

function FeaturedCard({
  pelada,
  onAction,
  onOpen,
}: {
  pelada: Pelada;
  onAction: () => void;
  onOpen: () => void;
}) {
  const action = getNextAction(pelada);
  const isLive = pelada.status === 'IN_PROGRESS';
  const statusChip = getMyStatusChip(pelada);
  const payChip = getMyPaymentChip(pelada);
  const max = pelada.maxPlayers || 0;
  const pct = max > 0 ? Math.min(100, Math.round((pelada.confirmedFieldCount / max) * 100)) : null;
  const spotsLeft = max > 0 ? Math.max(0, max - pelada.confirmedFieldCount) : null;
  const label = isLive
    ? 'Acontecendo agora'
    : pelada.status === 'FINISHED'
      ? 'Votação do MVP aberta'
      : 'Sua próxima pelada';

  return (
    <View style={styles.featured} accessibilityRole="summary">
      <View style={styles.featuredBody}>
        <View style={styles.featuredTopRow}>
          <View style={styles.featuredLabelRow}>
            {isLive ? <PulseDot color={colors.error} size={7} /> : null}
            <Text style={[styles.featuredLabel, isLive && { color: colors.error }]}>{label}</Text>
          </View>
          {!isLive && pelada.status === 'OPEN' ? (
            <Text style={styles.featuredLabel}>{relativeDay(pelada.dateTime)}</Text>
          ) : null}
        </View>

        <Text style={styles.featuredTitle} numberOfLines={2}>
          {pelada.title}
        </Text>

        <View style={styles.metaGrid}>
          <View style={styles.metaLine}>
            <Text style={styles.metaKey}>Quando</Text>
            <Text style={styles.metaValue}>
              {weekdayShort(pelada.dateTime).charAt(0) + weekdayShort(pelada.dateTime).slice(1).toLowerCase()},{' '}
              {dayOfMonth(pelada.dateTime)}/{String(new Date(pelada.dateTime).getMonth() + 1).padStart(2, '0')} ·{' '}
              {timeHHMM(pelada.dateTime)}
            </Text>
          </View>
          <View style={styles.metaLine}>
            <Text style={styles.metaKey}>Onde</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {pelada.location}
            </Text>
          </View>
          {pct !== null ? (
            <View style={styles.metaLine}>
              <Text style={styles.metaKey}>Lista</Text>
              <View style={styles.listMeter}>
                <Text style={styles.listCount}>
                  {pelada.confirmedFieldCount}/{max}
                </Text>
                <View style={styles.meterTrack}>
                  <View
                    style={[
                      styles.meterFill,
                      { width: `${pct}%`, backgroundColor: pct >= 100 ? colors.warning : colors.success },
                    ]}
                  />
                </View>
                <Text style={styles.metaHint}>
                  {spotsLeft === 0 ? 'lotada' : `${spotsLeft} ${spotsLeft === 1 ? 'vaga' : 'vagas'}`}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.chipsRow}>
          <Chip chip={statusChip} />
          {payChip ? <Chip chip={payChip} /> : null}
        </View>
      </View>

      <View style={styles.featuredActions}>
        <ScalePressable
          style={[styles.primaryBtn, isLive && { backgroundColor: colors.error }]}
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={action.label}
        >
          <Text style={[styles.primaryBtnText, isLive && { color: '#FFFFFF' }]}>{action.label}</Text>
        </ScalePressable>
        {action.kind !== 'OPEN' && (
          <ScalePressable
            style={styles.secondaryBtn}
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${pelada.title}`}
          >
            <Text style={styles.secondaryBtnText}>Abrir</Text>
          </ScalePressable>
        )}
      </View>
    </View>
  );
}

function PeladaRow({ pelada, onPress, isLast }: { pelada: Pelada; onPress: () => void; isLast: boolean }) {
  const chip = getRowChip(pelada);
  const roleNote =
    pelada.myRole === 'ORGANIZER' ? 'você organiza' : pelada.myRole === 'CO_ORGANIZER' ? 'co-organizador' : pelada.location;
  return (
    <TouchableOpacity
      style={[styles.row, !isLast && styles.rowDivider]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${pelada.title}, ${chip.label}`}
    >
      <View style={styles.dateBlock}>
        <Text style={styles.dateWeekday}>{weekdayShort(pelada.dateTime)}</Text>
        <Text style={styles.dateDay}>{dayOfMonth(pelada.dateTime)}</Text>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {pelada.title}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {timeHHMM(pelada.dateTime)} · {pelada.sport} · {roleNote}
        </Text>
      </View>
      <Chip chip={chip} />
    </TouchableOpacity>
  );
}

export function FeedScreen({ navigation }: Props) {
  const { isDesktop, containerMaxWidth, pagePadding, topSpace } = useResponsive();
  const { user } = useAuth();
  const [peladas, setPeladas] = useState<Pelada[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const standalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      Boolean((window.navigator as any).standalone);
    setIsStandalonePwa(standalone);

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  async function handleInstallApp() {
    if (installPrompt) {
      try {
        installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setInstallPrompt(null);
          setIsStandalonePwa(true);
        }
        return;
      } catch {
        // instrucoes manuais abaixo
      }
    }
    showMessage(
      'Instalar INFUT no celular',
      'No iPhone (Safari): toque em Compartilhar e depois em "Adicionar à Tela de Início".\n\nNo Android (Chrome): toque no menu (⋮) e escolha "Instalar aplicativo".'
    );
  }

  const loadPeladas = useCallback(async () => {
    try {
      setPeladas(await listPeladas());
    } catch (error) {
      console.error('Error loading peladas:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPeladas();
    }, [loadPeladas])
  );

  const unreadNotifications = useUnreadNotifications();

  // Toque numa notificacao abre o app em /?pelada=<id>
  useEffect(() => {
    const link = takePeladaLinkFromUrl();
    if (link) navigation.navigate('PeladaDetails', { peladaId: link.peladaId, quickRsvp: link.quickRsvp });
    refreshWebPushSubscription();
  }, [navigation]);

  useEffect(() => {
    const codeFromUrl = getInviteCodeFromUrl();
    if (!codeFromUrl) return;
    clearInviteCodeFromUrl();
    setJoining(true);
    joinPeladaByCode(codeFromUrl)
      .then(async (pelada) => {
        await loadPeladas();
        navigation.navigate('PeladaDetails', { peladaId: pelada.id });
      })
      .catch((error: any) => {
        showMessage('Convite', error.response?.data?.error || 'Não foi possível entrar pelo link de convite');
      })
      .finally(() => setJoining(false));
  }, [loadPeladas, navigation]);

  async function handleJoinByCode() {
    const code = inviteCode.trim().toUpperCase();
    if (code.length < 3) {
      showMessage('Código inválido', 'Digite o código de convite da pelada (ex: QUINTA)');
      return;
    }
    setJoining(true);
    try {
      const pelada = await joinPeladaByCode(code);
      setInviteCode('');
      await loadPeladas();
      navigation.navigate('PeladaDetails', { peladaId: pelada.id });
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Não foi possível entrar com este código');
    } finally {
      setJoining(false);
    }
  }

  const featured = useMemo(() => pickFeaturedPelada(peladas), [peladas]);
  const sorted = useMemo(() => sortPeladasForList(peladas), [peladas]);
  const pending = useMemo(
    () =>
      sorted.filter((p) => {
        const kind = getNextAction(p).kind;
        return kind === 'PAY' || kind === 'RSVP' || kind === 'VOTE';
      }),
    [sorted]
  );

  function openPelada(p: Pelada) {
    navigation.navigate('PeladaDetails', { peladaId: p.id });
  }

  function runAction(p: Pelada) {
    const action = getNextAction(p);
    switch (action.kind) {
      case 'LIVE':
        navigation.navigate('LivePelada', { peladaId: p.id });
        return;
      case 'VOTE':
      case 'RESULT':
        navigation.navigate('PostGame', { peladaId: p.id });
        return;
      case 'PAY':
        if (p.pixKey) {
          const payload = buildPeladaPix(p, p.myPlayer?.unitPrice || 0);
          if (payload) copyPixPayload(payload);
          else copyPixKey(p.pixKey);
        }
        openPelada(p);
        return;
      default:
        openPelada(p);
    }
  }

  const firstName = (user?.name || '').split(' ')[0];

  const header = (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.wordmark}>INFUT</Text>
        <Text style={styles.greeting}>{firstName ? `Olá, ${firstName}` : 'Suas peladas'}</Text>
      </View>
      <View style={styles.headerActions}>
        {Platform.OS === 'web' && !isStandalonePwa && (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleInstallApp}
            accessibilityRole="button"
            accessibilityLabel="Instalar o INFUT na tela inicial"
          >
            <Ionicons name="download-outline" size={19} color={colors.textPrimary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.navigate('Notifications')}
          accessibilityRole="button"
          accessibilityLabel={
            unreadNotifications > 0 ? `Notificações, ${unreadNotifications} não lidas` : 'Notificações'
          }
        >
          <Ionicons
            name={unreadNotifications > 0 ? 'notifications' : 'notifications-outline'}
            size={19}
            color={colors.textPrimary}
          />
          {unreadNotifications > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text>
            </View>
          )}
        </TouchableOpacity>
        <ScalePressable
          style={styles.createBtn}
          onPress={() => navigation.navigate('CreatePelada')}
          accessibilityRole="button"
          accessibilityLabel="Criar pelada"
        >
          <Ionicons name="add" size={18} color={colors.textInverse} />
          <Text style={styles.createBtnText}>Criar</Text>
        </ScalePressable>
      </View>
    </View>
  );

  const codeEntry = (
    <View style={styles.joinBar}>
      <Ionicons name="ticket-outline" size={18} color={colors.textMuted} style={{ marginLeft: 8 }} />
      <TextInput
        style={styles.joinInput}
        placeholder="Tem um código? Ex: QUINTA"
        placeholderTextColor={colors.textMuted}
        value={inviteCode}
        onChangeText={(v) => setInviteCode(maskInviteCode(v))}
        maxLength={12}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="go"
        onSubmitEditing={handleJoinByCode}
        accessibilityLabel="Código de convite da pelada"
      />
      <ScalePressable
        style={[styles.joinButton, joining && { opacity: 0.6 }]}
        onPress={handleJoinByCode}
        disabled={joining}
        accessibilityRole="button"
        accessibilityLabel="Entrar com o código"
      >
        {joining ? (
          <ActivityIndicator size="small" color={colors.textInverse} />
        ) : (
          <Text style={styles.joinButtonText}>Entrar</Text>
        )}
      </ScalePressable>
    </View>
  );

  const featuredBlock = featured ? (
    <FadeInView>
      <FeaturedCard pelada={featured} onAction={() => runAction(featured)} onOpen={() => openPelada(featured)} />
    </FadeInView>
  ) : null;

  const listBlock =
    sorted.length > 0 ? (
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Minhas peladas</Text>
          <Text style={styles.sectionCount}>{sorted.length}</Text>
        </View>
        <View style={styles.listCard}>
          {sorted.map((p, i) => (
            <PeladaRow key={p.id} pelada={p} onPress={() => openPelada(p)} isLast={i === sorted.length - 1} />
          ))}
        </View>
      </View>
    ) : null;

  const pendingBlock =
    pending.length > 0 ? (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Pendências</Text>
        <View style={styles.pendingList}>
          {pending.map((p) => {
            const action = getNextAction(p);
            return (
              <TouchableOpacity
                key={p.id}
                style={styles.pendingItem}
                onPress={() => runAction(p)}
                accessibilityRole="button"
                accessibilityLabel={`${action.label}: ${p.title}`}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {action.label}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {p.title} · {weekdayShort(p.dateTime).toLowerCase()} {dayOfMonth(p.dateTime)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    ) : null;

  const emptyState = (
    <FadeInView style={styles.emptyCard}>
      <View style={styles.emptyIconCircle}>
        <Ionicons name="football-outline" size={28} color={colors.textSecondary} />
      </View>
      <Text style={styles.emptyTitle}>Nenhuma pelada por aqui ainda</Text>
      <Text style={styles.emptySubtitle}>
        Crie a sua, encontre jogos abertos na região ou entre com o código que mandaram no grupo.
      </Text>
      <View style={styles.emptyActionsRow}>
        <ScalePressable
          style={styles.primaryBtn}
          onPress={() => navigation.navigate('CreatePelada')}
          accessibilityRole="button"
          accessibilityLabel="Criar pelada"
        >
          <Text style={styles.primaryBtnText}>Criar pelada</Text>
        </ScalePressable>
        <ScalePressable
          style={styles.secondaryBtn}
          onPress={() => navigation.navigate('Explorar')}
          accessibilityRole="button"
          accessibilityLabel="Explorar peladas abertas"
        >
          <Text style={styles.secondaryBtnText}>Explorar</Text>
        </ScalePressable>
      </View>
    </FadeInView>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: pagePadding, paddingTop: topSpace, paddingBottom: isDesktop ? spacing.xxl : 104 },
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadPeladas();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <View style={[styles.page, { maxWidth: containerMaxWidth }]}>
        {header}
        {codeEntry}
        {peladas
          .filter((p) => p.openVotingEdition)
          .map((p) => {
            const d = new Date(p.openVotingEdition!.dateTime);
            const day = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
            return (
              <TouchableOpacity
                key={`vote-${p.openVotingEdition!.id}`}
                style={styles.voteBanner}
                onPress={() => navigation.navigate('PostGame', { peladaId: p.openVotingEdition!.id })}
                accessibilityRole="button"
                accessibilityLabel={`Votação da ${p.title} de ${day} aberta. Votar`}
              >
                <Ionicons name="trophy" size={18} color={colors.gold} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.voteBannerTitle} numberOfLines={1}>
                    {p.title}
                  </Text>
                  <Text style={styles.voteBannerText}>Votação de {day} aberta: MVP e Seleção da semana</Text>
                </View>
                <Text style={styles.voteBannerCta}>Votar</Text>
              </TouchableOpacity>
            );
          })}

        {loading && peladas.length === 0 ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Carregando suas peladas…</Text>
          </View>
        ) : peladas.length === 0 ? (
          emptyState
        ) : isDesktop ? (
          <View style={styles.desktopColumns}>
            <View style={styles.desktopMain}>
              {featuredBlock}
              {listBlock}
            </View>
            <View style={styles.desktopSide}>{pendingBlock}</View>
          </View>
        ) : (
          <>
            {featuredBlock}
            {listBlock}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { alignItems: 'center' },
    page: { width: '100%', gap: spacing.lg - 4 },

    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    headerText: { flex: 1, minWidth: 0, gap: 2 },
    wordmark: {
      fontFamily: fonts.display,
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: 0.5,
      color: colors.textPrimary,
    },
    greeting: { fontSize: fonts.sizes.sm, color: colors.textSecondary },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    iconBtn: {
      width: 44,
      height: 44,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    bellBadge: {
      position: 'absolute',
      top: -5,
      right: -5,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: 9,
      backgroundColor: colors.error,
      borderWidth: 2,
      borderColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', lineHeight: 12 },
    createBtn: {
      height: 44,
      paddingHorizontal: 14,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    createBtnText: { color: colors.textInverse, fontWeight: '700', fontSize: fonts.sizes.md - 1 },

    voteBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.gold,
      backgroundColor: colors.goldSoft,
    },
    voteBannerTitle: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.sm + 1 },
    voteBannerText: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, marginTop: 2 },
    voteBannerCta: { color: colors.gold, fontWeight: '800', fontSize: fonts.sizes.sm + 1 },
    joinBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: 6,
      borderRadius: borderRadius.md + 2,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    joinInput: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: spacing.sm + 2,
      color: colors.textPrimary,
      fontSize: fonts.sizes.md,
      fontWeight: '600',
      letterSpacing: 1,
    },
    joinButton: {
      height: 44,
      paddingHorizontal: spacing.md + 2,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    joinButtonText: { color: colors.textInverse, fontWeight: '700', fontSize: fonts.sizes.md - 1 },

    featured: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      overflow: 'hidden',
    },
    featuredBody: { padding: spacing.md, gap: spacing.sm + 4 },
    featuredTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    featuredLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    featuredLabel: { fontSize: fonts.sizes.xs + 1, fontWeight: '600', color: colors.textSecondary },
    featuredTitle: {
      fontSize: 22,
      fontWeight: '700',
      letterSpacing: -0.3,
      color: colors.textPrimary,
    },
    metaGrid: { gap: 6 },
    metaLine: { flexDirection: 'row', alignItems: 'center' },
    metaKey: { width: 64, fontSize: fonts.sizes.sm, color: colors.textMuted, lineHeight: 20 },
    metaValue: {
      flex: 1,
      minWidth: 0,
      fontSize: fonts.sizes.sm,
      color: colors.textPrimary,
      lineHeight: 20,
    },
    metaHint: { fontSize: fonts.sizes.sm, color: colors.textSecondary },
    listMeter: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    listCount: {
      fontFamily: fonts.display,
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    meterTrack: {
      flex: 1,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.surfaceLight,
      overflow: 'hidden',
    },
    meterFill: { height: '100%', borderRadius: 2 },
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: borderRadius.full },
    chipText: { fontSize: fonts.sizes.xs + 1, fontWeight: '600' },
    featuredActions: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.md,
    },
    primaryBtn: {
      flex: 1,
      minHeight: 48,
      paddingHorizontal: spacing.md,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: { color: colors.textInverse, fontWeight: '700', fontSize: fonts.sizes.md },
    secondaryBtn: {
      minHeight: 48,
      paddingHorizontal: spacing.md,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: { color: colors.textPrimary, fontWeight: '600', fontSize: fonts.sizes.md - 1 },

    section: { gap: spacing.sm },
    sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    sectionTitle: { fontSize: fonts.sizes.md + 1, fontWeight: '700', color: colors.textPrimary },
    sectionCount: { fontSize: fonts.sizes.xs + 1, color: colors.textMuted },
    listCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      paddingHorizontal: spacing.sm + 6,
      paddingVertical: spacing.sm + 6,
      minHeight: 64,
    },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.borderLight },
    dateBlock: { width: 44, alignItems: 'center' },
    dateWeekday: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
    dateDay: {
      fontFamily: fonts.display,
      fontSize: 24,
      fontWeight: '800',
      lineHeight: 26,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    rowText: { flex: 1, minWidth: 0, gap: 2 },
    rowTitle: { fontSize: fonts.sizes.md - 1, fontWeight: '600', color: colors.textPrimary },
    rowSub: { fontSize: fonts.sizes.xs + 1, color: colors.textSecondary },

    pendingList: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      padding: spacing.sm,
      gap: spacing.xs,
    },
    pendingItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 56,
      paddingHorizontal: spacing.sm + 4,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },

    desktopColumns: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' },
    desktopMain: { flex: 2, minWidth: 0, gap: spacing.lg },
    desktopSide: { flex: 1, minWidth: 0, gap: spacing.lg },

    loadingCard: {
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.xxl,
    },
    loadingText: { color: colors.textSecondary, fontSize: fonts.sizes.sm },

    emptyCard: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      padding: spacing.lg,
      alignItems: 'center',
      gap: spacing.sm + 4,
    },
    emptyIconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: { fontSize: fonts.sizes.lg, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
    emptySubtitle: {
      fontSize: fonts.sizes.sm,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      maxWidth: 420,
    },
    emptyActionsRow: { flexDirection: 'row', gap: spacing.sm, alignSelf: 'stretch', marginTop: spacing.xs },
  })
);
