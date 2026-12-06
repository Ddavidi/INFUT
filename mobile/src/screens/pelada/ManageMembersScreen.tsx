// Manage Members Screen - Configure Mensalista/Avulso, Co-organizers, Guests & Removals
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppStackParamList } from '../../navigation';
import {
  addGuestPlayer,
  getPeladaById,
  removePlayerFromPelada,
  updatePlayerCheckin,
  updatePlayerRole,
  updatePlayerListStatus,
} from '../../services/peladaService';
import { Pelada, PeladaPlayer } from '../../types';
import { colors, fonts, spacing, borderRadius, shadows, themed } from '../../constants/theme';
import { showConfirm, showMessage } from '../../utils/alerts';
import { useResponsive } from '../../hooks/useResponsive';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../../components/ui/Avatar';
import { usePeladaLiveSync } from '../../hooks/usePeladaLiveSync';
import { SkillStars } from '../../components/pelada/SkillStars';
import { ActionSheet } from '../../components/ui/ActionSheet';
import { buildListStatusItems } from '../../components/pelada/listStatusItems';

type Props = NativeStackScreenProps<AppStackParamList, 'ManageMembers'>;

const HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

export function ManageMembersScreen({ navigation, route }: Props) {
  const { peladaId } = route.params;
  const { isDesktop, containerMaxWidth, pagePadding, topSpace } = useResponsive();

  const [pelada, setPelada] = useState<Pelada | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [guestName, setGuestName] = useState('');
  const [guestGoalkeeper, setGuestGoalkeeper] = useState(false);
  const [editPlayer, setEditPlayer] = useState<PeladaPlayer | null>(null);

  const loadPelada = useCallback(async () => {
    try {
      const data = await getPeladaById(peladaId);
      setPelada(data);
    } catch (error: any) {
      const msg = error.response?.data?.error || 'Erro ao carregar membros';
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

  const isOrganizer = pelada?.myRole === 'ORGANIZER';
  const canManage = pelada?.myRole === 'ORGANIZER' || pelada?.myRole === 'CO_ORGANIZER';

  async function runAction(fn: () => Promise<Pelada>, successToast?: string) {
    setActionLoading(true);
    try {
      const updated = await fn();
      setPelada(updated);
      if (successToast) {
        showMessage('Pronto!', successToast);
      }
    } catch (error: any) {
      const msg = error.response?.data?.error || 'Não foi possível concluir a ação';
      showMessage('Erro', msg);
    } finally {
      setActionLoading(false);
    }
  }

  function handleAddGuest() {
    if (!pelada) return;
    if (guestName.trim().length < 2) {
      showMessage('Nome inválido', 'Digite o nome do convidado');
      return;
    }
    runAction(async () => {
      const updated = await addGuestPlayer(pelada.id, {
        guestName: guestName.trim(),
        isGoalkeeper: guestGoalkeeper,
      });
      setGuestName('');
      setGuestGoalkeeper(false);
      return updated;
    });
  }

  function handleRemoveMember(player: PeladaPlayer) {
    if (!pelada) return;
    showConfirm(
      'Remover do Grupo',
      `Deseja remover "${player.displayName}" desta pelada?`,
      () => runAction(() => removePlayerFromPelada(pelada.id, player.id), `${player.displayName} removido(a).`),
      'Remover'
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <View style={styles.stateCard}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>Carregando membros da pelada…</Text>
        </View>
      </View>
    );
  }

  if (!pelada || !canManage) {
    return (
      <View style={styles.centered}>
        <View style={styles.stateCard}>
          <Text style={styles.stateTitle}>Acesso Restrito</Text>
          <Text style={styles.stateText}>
            Apenas o organizador e os co-organizadores podem configurar os membros desta pelada.
          </Text>
          <TouchableOpacity
            style={styles.backPillBtn}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Voltar para detalhes da pelada"
          >
            <Text style={styles.backBtnText}>← Voltar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const confirmedGoalkeepers = pelada.players.filter(
    (p) => p.status === 'CONFIRMED' && p.isGoalkeeper
  );
  const confirmedLine = pelada.players.filter(
    (p) => p.status === 'CONFIRMED' && !p.isGoalkeeper
  );
  // lista de espera: ordem de chegada (decide quem sobe quando abre vaga)
  const waitlist = pelada.players
    .filter((p) => p.status === 'WAITLIST')
    .sort((a, b) => new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime());
  const declined = pelada.players.filter((p) => p.status === 'DECLINED');
  const noAnswer = pelada.players.filter((p) => p.status === 'INVITED');

  function renderMemberCard(player: PeladaPlayer, index: number) {
    const isMensalista = player.memberType === 'MENSALISTA';
    const roleLabel =
      player.role === 'ORGANIZER'
        ? 'Organizador'
        : player.role === 'CO_ORGANIZER'
        ? 'Co-organizador'
        : player.guestName
        ? 'Convidado'
        : 'Jogador';

    return (
      <View key={player.id} style={styles.memberRow}>
        <View style={styles.memberInfoRow}>
          <Avatar name={player.displayName} photoUrl={player.user?.photoUrl} size={38} borderColor={colors.borderStrong} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.memberName} numberOfLines={1}>
              {index + 1}. {player.displayName}
            </Text>
            <Text style={styles.memberMeta}>
              {player.isGoalkeeper ? 'Goleiro' : player.position || 'Jogador de linha'} • {roleLabel}
            </Text>
          </View>
        </View>

        {player.skillKey && !player.isGoalkeeper ? (
          <SkillStars
            peladaId={pelada!.id}
            playerKey={player.skillKey}
            playerName={player.displayName}
            rating={player.skillRating}
            auto={player.skillAuto}
            games={player.skillGames}
          />
        ) : null}

        <View style={styles.actionsWrap}>
          {pelada!.status !== 'FINISHED' ? (
            <TouchableOpacity
              style={[styles.actionChip, styles.avulsoChip]}
              disabled={actionLoading}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={`Mudar situação de ${player.displayName} na lista`}
              onPress={() => setEditPlayer(player)}
            >
              <Text style={[styles.actionChipText, { color: colors.textPrimary }]}>Mudar na lista</Text>
            </TouchableOpacity>
          ) : null}
          {player.userId ? (
            <TouchableOpacity
              style={[
                styles.actionChip,
                isMensalista ? styles.mensalistaChip : styles.avulsoChip,
              ]}
              disabled={actionLoading}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={`Alternar ${player.displayName} entre Mensalista e Avulso`}
              onPress={() =>
                runAction(() =>
                  updatePlayerCheckin(pelada!.id, player.id, {
                    memberType: isMensalista ? 'DIARISTA' : 'MENSALISTA',
                  })
                )
              }
            >
              <Text
                style={[
                  styles.actionChipText,
                  { color: isMensalista ? colors.info : colors.textSecondary },
                ]}
              >
                {isMensalista ? 'Mensalista' : 'Avulso'}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.actionChip, styles.avulsoChip]}>
              <Text style={[styles.actionChipText, { color: colors.textMuted }]}>
                Convidado (Avulso)
              </Text>
            </View>
          )}

          {isOrganizer && player.userId && player.role !== 'ORGANIZER' && (
            <TouchableOpacity
              style={[
                styles.actionChip,
                styles.coOrgChip,
                player.role === 'CO_ORGANIZER' && styles.coOrgChipActive,
              ]}
              disabled={actionLoading}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={
                player.role === 'CO_ORGANIZER'
                  ? `Remover cargo de co-organizador de ${player.displayName}`
                  : `Promover ${player.displayName} a co-organizador`
              }
              onPress={() =>
                runAction(() =>
                  updatePlayerRole(
                    pelada!.id,
                    player.id,
                    player.role === 'CO_ORGANIZER' ? 'PLAYER' : 'CO_ORGANIZER'
                  )
                )
              }
            >
              <Text
                style={[
                  styles.actionChipText,
                  { color: player.role === 'CO_ORGANIZER' ? colors.info : colors.textSecondary },
                ]}
              >
                {player.role === 'CO_ORGANIZER' ? 'Co-org ✓' : '+ Co-org'}
              </Text>
            </TouchableOpacity>
          )}

          {player.role !== 'ORGANIZER' && (
            <TouchableOpacity
              style={[styles.actionChip, styles.removeChip]}
              disabled={actionLoading}
              hitSlop={HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={`Remover ${player.displayName} do grupo`}
              onPress={() => handleRemoveMember(player)}
            >
              <Text style={[styles.actionChipText, { color: colors.error }]}>Remover</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  const leftColumnCards = (
    <>
      <Text style={styles.mmHint}>
        Use “Mudar na lista” para confirmar alguém na linha ou no gol, tirar da espera ou marcar sem resposta. Toque em Mensalista/Avulso para trocar o tipo (muda o valor que a pessoa paga). Co-organizadores podem gerenciar a pelada com você.
      </Text>

      {/* Add Guest Card */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Adicionar Convidado Avulso</Text>
        <View style={styles.guestForm}>
          <TextInput
            style={styles.guestInput}
            placeholder="Nome do amigo (ex: Carlos)"
            placeholderTextColor={colors.textMuted}
            value={guestName}
            onChangeText={setGuestName}
            maxLength={40}
            accessibilityLabel="Nome do convidado avulso"
          />
          <TouchableOpacity
            style={[styles.gkToggle, guestGoalkeeper && styles.gkToggleActive]}
            onPress={() => setGuestGoalkeeper((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="Marcar convidado como goleiro"
            accessibilityState={{ selected: guestGoalkeeper }}
          >
            <Text
              style={[
                styles.gkToggleText,
                guestGoalkeeper && { color: colors.primary },
              ]}
            >
              Goleiro
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addGuestBtn}
            onPress={handleAddGuest}
            disabled={actionLoading}
            accessibilityRole="button"
            accessibilityLabel="Adicionar convidado"
          >
            <Text style={styles.addGuestBtnText}>Adicionar</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Goalkeepers */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleNoMargin}>Goleiros Confirmados</Text>
          <View style={styles.countTag}>
            <Text style={styles.countTagText}>{confirmedGoalkeepers.length}</Text>
          </View>
        </View>
        {confirmedGoalkeepers.length === 0 ? (
          <Text style={styles.emptyText}>Nenhum goleiro confirmado.</Text>
        ) : (
          confirmedGoalkeepers.map((p, i) => renderMemberCard(p, i))
        )}
      </View>
    </>
  );

  const rightColumnCards = (
    <>
      {/* Line Players */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitleNoMargin}>Jogadores de Linha</Text>
          <View style={styles.countTag}>
            <Text style={styles.countTagText}>
              {confirmedLine.length}
              {pelada.maxPlayers ? `/${pelada.maxPlayers}` : ''}
            </Text>
          </View>
        </View>
        {confirmedLine.length === 0 ? (
          <Text style={styles.emptyText}>Nenhum jogador de linha confirmado.</Text>
        ) : (
          confirmedLine.map((p, i) => renderMemberCard(p, i))
        )}
      </View>

      {/* Waitlist */}
      {waitlist.length > 0 && (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitleNoMargin, { color: colors.warning }]}>
              Lista de Espera
            </Text>
            <View style={[styles.countTag, { backgroundColor: colors.warningSoft }]}>
              <Text style={[styles.countTagText, { color: colors.warning }]}>
                {waitlist.length}
              </Text>
            </View>
          </View>
          {waitlist.map((p, i) => renderMemberCard(p, i))}
        </View>
      )}

      {/* Nao responderam */}
      {noAnswer.length > 0 && (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitleNoMargin, { color: colors.textSecondary }]}>Não responderam</Text>
            <View style={styles.countTag}>
              <Text style={styles.countTagText}>{noAnswer.length}</Text>
            </View>
          </View>
          {noAnswer.map((p, i) => renderMemberCard(p, i))}
        </View>
      )}

      {/* Declined */}
      {declined.length > 0 && (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitleNoMargin, { color: colors.textMuted }]}>
              Não vão
            </Text>
            <View style={styles.countTag}>
              <Text style={styles.countTagText}>{declined.length}</Text>
            </View>
          </View>
          {declined.map((p, i) => renderMemberCard(p, i))}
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
              maxWidth: containerMaxWidth,
              paddingHorizontal: pagePadding,
              paddingTop: topSpace,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.mmBackBtn}
            accessibilityRole="button"
            accessibilityLabel="Voltar para a pelada"
          >
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              Membros e convidados
            </Text>
            <Text style={styles.mmSub} numberOfLines={1}>
              {pelada.title} · #{pelada.inviteCode}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: pagePadding }]}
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
        <View style={[styles.pageContainer, { maxWidth: containerMaxWidth }]}>
          {isDesktop ? (
            <View style={styles.desktopColumns}>
              <View style={styles.desktopLeftCol}>{leftColumnCards}</View>
              <View style={styles.desktopRightCol}>{rightColumnCards}</View>
            </View>
          ) : (
            <>
              {leftColumnCards}
              {rightColumnCards}
            </>
          )}
        </View>
      </ScrollView>

      {editPlayer ? (
        <ActionSheet
          visible
          title={`${editPlayer.displayName}: mudar na lista`}
          items={buildListStatusItems(editPlayer, (choice) => {
            const target = editPlayer;
            runAction(() =>
              updatePlayerListStatus(pelada.id, target.id, choice.status, choice.isGoalkeeper)
            );
          })}
          onClose={() => setEditPlayer(null)}
        />
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  mmBackBtn: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  mmSub: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
  mmHint: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 20, marginBottom: spacing.md },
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
  stateTitle: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.lg,
    fontWeight: '800',
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    textAlign: 'center',
    lineHeight: 20,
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
  topBar: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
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
  codePill: {
    backgroundColor: colors.surfaceLight,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 3,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  codePillText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
    letterSpacing: 1,
  },
  scrollContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  pageContainer: {
    width: '100%',
    alignSelf: 'center',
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
    flex: 1.15,
    minWidth: 0,
  },
  infoBanner: {
    backgroundColor: colors.surfaceLight,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  infoBannerTitle: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.md,
    fontWeight: '800',
    marginBottom: 4,
  },
  infoBannerText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    lineHeight: 20,
  },
  boldAccent: {
    color: colors.textPrimary,
    fontWeight: '700',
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
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm + 4,
  },
  sectionTitle: {
    fontSize: fonts.sizes.md,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: spacing.sm + 4,
  },
  sectionTitleNoMargin: {
    fontSize: fonts.sizes.md,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  countTag: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  countTagText: {
    color: colors.textPrimary,
    fontSize: fonts.sizes.xs,
    fontWeight: '800',
  },
  guestForm: {
    flexDirection: 'row',
    gap: spacing.xs + 4,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  guestInput: {
    flex: 1,
    minWidth: 170,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    color: colors.textPrimary,
    fontSize: fonts.sizes.md,
    minHeight: 46,
  },
  gkToggle: {
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
    minHeight: 46,
    justifyContent: 'center',
  },
  gkToggleActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  gkToggleText: { color: colors.textSecondary, fontSize: fonts.sizes.sm, fontWeight: '700' },
  addGuestBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.md,
    minHeight: 46,
    justifyContent: 'center',
  },
  addGuestBtnText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.sm },
  emptyText: {
    color: colors.textMuted,
    fontSize: fonts.sizes.sm,
    fontStyle: 'italic',
  },
  memberRow: {
    paddingVertical: spacing.sm + 4,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: spacing.sm + 2,
  },
  memberInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.sm,
    fontWeight: '800',
  },
  memberName: { color: colors.textPrimary, fontSize: fonts.sizes.sm + 1, fontWeight: '700' },
  memberMeta: { color: colors.textMuted, fontSize: fonts.sizes.xs, marginTop: 2 },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
  },
  actionChip: {
    borderWidth: 1,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 3,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mensalistaChip: {
    borderColor: colors.info,
    backgroundColor: colors.infoSoft,
  },
  avulsoChip: {
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
  },
  coOrgChip: {
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceLight,
  },
  coOrgChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  removeChip: {
    borderColor: colors.error,
    backgroundColor: colors.errorSoft,
  },
  actionChipText: {
    fontSize: fonts.sizes.xs + 1,
    fontWeight: '700',
  },
}));

