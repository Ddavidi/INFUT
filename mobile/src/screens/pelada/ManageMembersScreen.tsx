// Membros do grupo: lista de todos os membros, separados so em goleiros e demais.
// Aqui o organizador define quem e mensalista ou avulso, co-organizadores e remocoes.
// Presenca (confirmado, espera, sem resposta) fica na lista de cada pelada, nao aqui.
import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppStackParamList } from '../../navigation';
import {
  getPeladaById,
  removePlayerFromPelada,
  updatePlayerCheckin,
  updatePlayerRole,
} from '../../services/peladaService';
import { Pelada, PeladaPlayer } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { showConfirm, showMessage } from '../../utils/alerts';
import { useResponsive } from '../../hooks/useResponsive';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../../components/ui/Avatar';
import { usePeladaLiveSync } from '../../hooks/usePeladaLiveSync';

type Props = NativeStackScreenProps<AppStackParamList, 'ManageMembers'>;

const HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };

/** goleiro do grupo: marcado como goleiro ou com a posicao de goleiro no perfil */
function isKeeper(p: PeladaPlayer) {
  const pos = (p.position || '').toLowerCase();
  return Boolean(p.isGoalkeeper) || pos.includes('goleir');
}

export function ManageMembersScreen({ navigation, route }: Props) {
  const { peladaId } = route.params;
  const { isDesktop, containerMaxWidth, pagePadding, topSpace } = useResponsive();

  const [pelada, setPelada] = useState<Pelada | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadPelada = useCallback(async () => {
    try {
      setPelada(await getPeladaById(peladaId));
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Erro ao carregar membros');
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

  // Tempo real: quando alguem muda algo, atualiza sozinha
  const silentReload = useCallback(async () => {
    try {
      setPelada(await getPeladaById(peladaId));
    } catch {
      // tenta no proximo ciclo
    }
  }, [peladaId]);
  usePeladaLiveSync(peladaId, { currentVersion: pelada?.syncVersion, reload: silentReload });

  const isOrganizer = pelada?.myRole === 'ORGANIZER';
  const canManage = pelada?.myRole === 'ORGANIZER' || pelada?.myRole === 'CO_ORGANIZER';

  const { keepers, others, mensalistas } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = (pelada?.players || [])
      .filter((p) => !q || p.displayName.toLowerCase().includes(q))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' }));
    return {
      keepers: all.filter(isKeeper),
      others: all.filter((p) => !isKeeper(p)),
      mensalistas: (pelada?.players || []).filter((p) => p.memberType === 'MENSALISTA').length,
    };
  }, [pelada, search]);

  async function runAction(playerId: string, fn: () => Promise<Pelada>, successToast?: string) {
    setBusyId(playerId);
    try {
      setPelada(await fn());
      if (successToast) showMessage('Pronto!', successToast);
    } catch (error: any) {
      showMessage('Erro', error.response?.data?.error || 'Não foi possível concluir a ação');
    } finally {
      setBusyId(null);
    }
  }

  function handleRemove(player: PeladaPlayer) {
    if (!pelada) return;
    showConfirm(
      'Remover do grupo',
      `Deseja remover "${player.displayName}" do grupo?`,
      () => runAction(player.id, () => removePlayerFromPelada(pelada.id, player.id), `${player.displayName} removido(a).`),
      'Remover'
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!pelada || !canManage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.stateText}>Só o organizador e os co-organizadores veem os membros do grupo.</Text>
        <TouchableOpacity style={styles.backPill} onPress={() => navigation.goBack()} accessibilityRole="button">
          <Text style={styles.backPillText}>Voltar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  function renderRow(player: PeladaPlayer, isLast: boolean) {
    const isMensalista = player.memberType === 'MENSALISTA';
    const isGuest = !player.userId;
    const busy = busyId === player.id;
    const roleNote =
      player.role === 'ORGANIZER'
        ? 'Organizador'
        : player.role === 'CO_ORGANIZER'
          ? 'Co-organizador'
          : isGuest
            ? 'Convidado'
            : player.position || null;

    return (
      <View key={player.id} style={[styles.row, !isLast && styles.rowDivider]}>
        <Avatar name={player.displayName} photoUrl={player.user?.photoUrl} size={32} borderColor={colors.borderStrong} />
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>
            {player.displayName}
          </Text>
          {roleNote ? (
            <Text style={styles.meta} numberOfLines={1}>
              {roleNote}
            </Text>
          ) : null}
        </View>

        {!isGuest ? (
          <TouchableOpacity
            style={[styles.chip, isMensalista ? styles.chipMensal : styles.chipAvulso]}
            disabled={busy}
            hitSlop={HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={`${player.displayName}: ${isMensalista ? 'mensalista' : 'avulso'}. Tocar para trocar`}
            onPress={() =>
              runAction(player.id, () =>
                updatePlayerCheckin(pelada!.id, player.id, { memberType: isMensalista ? 'DIARISTA' : 'MENSALISTA' })
              )
            }
          >
            <Text style={[styles.chipText, { color: isMensalista ? colors.info : colors.textSecondary }]}>
              {isMensalista ? 'Mensalista' : 'Avulso'}
            </Text>
          </TouchableOpacity>
        ) : null}

        {isOrganizer && !isGuest && player.role !== 'ORGANIZER' ? (
          <TouchableOpacity
            style={[styles.chip, player.role === 'CO_ORGANIZER' ? styles.chipCoOrgOn : styles.chipAvulso]}
            disabled={busy}
            hitSlop={HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={
              player.role === 'CO_ORGANIZER'
                ? `Tirar ${player.displayName} de co-organizador`
                : `Tornar ${player.displayName} co-organizador`
            }
            onPress={() =>
              runAction(player.id, () =>
                updatePlayerRole(pelada!.id, player.id, player.role === 'CO_ORGANIZER' ? 'PLAYER' : 'CO_ORGANIZER')
              )
            }
          >
            <Text style={[styles.chipText, { color: player.role === 'CO_ORGANIZER' ? colors.info : colors.textSecondary }]}>
              {player.role === 'CO_ORGANIZER' ? 'Co-org ✓' : 'Co-org'}
            </Text>
          </TouchableOpacity>
        ) : null}

        {player.role !== 'ORGANIZER' ? (
          <TouchableOpacity
            style={styles.removeBtn}
            disabled={busy}
            hitSlop={HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={`Remover ${player.displayName} do grupo`}
            onPress={() => handleRemove(player)}
          >
            <Ionicons name="trash-outline" size={16} color={colors.error} />
          </TouchableOpacity>
        ) : (
          <View style={styles.removeBtn} />
        )}
      </View>
    );
  }

  function section(title: string, list: PeladaPlayer[], empty: string) {
    return (
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>{title}</Text>
          <View style={styles.countTag}>
            <Text style={styles.countTagText}>{list.length}</Text>
          </View>
        </View>
        {list.length === 0 ? (
          <Text style={styles.empty}>{empty}</Text>
        ) : (
          list.map((p, i) => renderRow(p, i === list.length - 1))
        )}
      </View>
    );
  }

  const totalMembers = pelada.players.length;
  const keepersBlock = section('Goleiros', keepers, search ? 'Nenhum goleiro com esse nome.' : 'Nenhum goleiro no grupo.');
  const othersBlock = section('Jogadores', others, search ? 'Ninguém com esse nome.' : 'Nenhum jogador no grupo.');

  return (
    <View style={styles.container}>
      <View style={styles.topArea}>
        <View
          style={[
            styles.topBar,
            { maxWidth: containerMaxWidth + pagePadding * 2, paddingHorizontal: pagePadding, paddingTop: topSpace },
          ]}
        >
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
              Membros do grupo
            </Text>
            <Text style={styles.topSub} numberOfLines={1}>
              {pelada.title} · {totalMembers} membros · {mensalistas} mensalistas
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingHorizontal: pagePadding }]}
        keyboardShouldPersistTaps="handled"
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
        <View style={[styles.page, { maxWidth: containerMaxWidth }]}>
          <Text style={styles.hint}>
            Toque em Mensalista/Avulso para trocar o tipo de cada membro (muda o valor que a pessoa paga).
            {isOrganizer ? ' Co-organizadores ajudam você a gerenciar o grupo.' : ''} A presença de cada pelada fica na
            lista da própria pelada.
          </Text>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput
              style={[styles.searchInput, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
              placeholder="Buscar membro"
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
              accessibilityLabel="Buscar membro"
            />
          </View>

          {isDesktop ? (
            <View style={styles.columns}>
              <View style={styles.colSide}>{keepersBlock}</View>
              <View style={styles.colMain}>{othersBlock}</View>
            </View>
          ) : (
            <>
              {keepersBlock}
              {othersBlock}
            </>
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
      padding: spacing.lg,
      backgroundColor: colors.background,
    },
    stateText: { color: colors.textSecondary, fontSize: fonts.sizes.sm, textAlign: 'center' },
    backPill: {
      paddingHorizontal: spacing.lg,
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceLight,
    },
    backPillText: { color: colors.textPrimary, fontWeight: '700' },
    topArea: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
    topBar: {
      width: '100%',
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingBottom: spacing.md,
    },
    backBtn: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
    topTitle: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    topSub: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    scroll: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.xxl },
    page: { width: '100%', gap: spacing.md },
    hint: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 20 },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      minHeight: 44,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    searchInput: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md, paddingVertical: 10 },
    columns: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
    colSide: { flex: 2, minWidth: 0 },
    colMain: { flex: 3, minWidth: 0 },
    card: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.xs,
      marginBottom: spacing.xs,
    },
    cardTitle: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    countTag: {
      minWidth: 26,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
    },
    countTagText: { color: colors.textSecondary, fontSize: fonts.sizes.xs, fontWeight: '800' },
    empty: { color: colors.textMuted, fontSize: fonts.sizes.sm, paddingVertical: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 7 },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
    rowText: { flex: 1, minWidth: 0 },
    name: { color: colors.textPrimary, fontSize: fonts.sizes.sm + 1, fontWeight: '700' },
    meta: { color: colors.textMuted, fontSize: fonts.sizes.xs },
    chip: {
      minHeight: 30,
      paddingHorizontal: 10,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipMensal: { borderColor: colors.info, backgroundColor: colors.infoSoft },
    chipAvulso: { borderColor: colors.borderStrong, backgroundColor: colors.surfaceLight },
    chipCoOrgOn: { borderColor: colors.info, backgroundColor: colors.infoSoft },
    chipText: { fontSize: fonts.sizes.xs, fontWeight: '700' },
    removeBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  })
);
