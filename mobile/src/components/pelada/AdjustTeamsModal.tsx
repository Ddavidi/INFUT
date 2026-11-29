// Ajuste manual dos times durante o jogo: substituicao, troca entre times, mandar para a fila, tirar do jogo
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { TeamBadge } from './TeamBadge';
import { DrawnTeamPlayer, Pelada } from '../../types';
import { AdjustTeamsAction } from '../../services/peladaService';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { textOnColor } from '../../utils/teamColors';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  visible: boolean;
  pelada: Pelada;
  colorOf: (teamName: string) => string;
  photoById: Record<string, string | null | undefined>;
  busy: boolean;
  onApply: (action: AdjustTeamsAction) => Promise<boolean>;
  onClose: () => void;
}

type Place = { kind: 'TEAM'; teamName: string } | { kind: 'QUEUE' } | { kind: 'OUT' };
interface Entry {
  player: DrawnTeamPlayer;
  place: Place;
}
interface Group {
  key: string;
  title: string;
  color?: string;
  entries: Entry[];
}

export function AdjustTeamsModal({ visible, pelada, colorOf, photoById, busy, onApply, onClose }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  useEscapeKey(visible, () => {
    setSelectedId(null);
    setSwapping(false);
    onClose();
  });

  const groups = useMemo<Group[]>(() => {
    const inGame = new Set<string>();
    const teamGroups: Group[] = pelada.teams.map((t) => {
      t.players.forEach((p) => inGame.add(p.id));
      return {
        key: `team:${t.name}`,
        title: t.name,
        color: colorOf(t.name),
        entries: t.players.map((p) => ({ player: p, place: { kind: 'TEAM', teamName: t.name } as Place })),
      };
    });
    const queue = [...(pelada.waitingQueue || []), ...(pelada.lastLoserPool || [])];
    queue.forEach((p) => inGame.add(p.id));
    const outside = pelada.players
      .filter((p) => p.status === 'CONFIRMED' && p.attendanceStatus === 'PRESENT' && !inGame.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.displayName,
        position: p.position || null,
        isGoalkeeper: p.isGoalkeeper,
      }));
    return [
      ...teamGroups,
      { key: 'queue', title: 'Fila de próximos', entries: queue.map((p) => ({ player: p, place: { kind: 'QUEUE' } as Place })) },
      { key: 'out', title: 'Presentes fora do jogo', entries: outside.map((p) => ({ player: p, place: { kind: 'OUT' } as Place })) },
    ].filter((g) => g.entries.length > 0);
  }, [pelada, colorOf]);

  const all = groups.flatMap((g) => g.entries);
  const selected = all.find((e) => e.player.id === selectedId) || null;

  function reset() {
    setSelectedId(null);
    setSwapping(false);
  }

  function close() {
    reset();
    onClose();
  }

  async function apply(action: AdjustTeamsAction) {
    const ok = await onApply(action);
    if (ok) reset();
  }

  function placeLabel(place: Place) {
    if (place.kind === 'TEAM') return place.teamName;
    if (place.kind === 'QUEUE') return 'na fila';
    return 'fora do jogo';
  }

  function renderEntry(entry: Entry, onPress: () => void, groupColor?: string) {
    const color = groupColor || colors.surfaceElevated;
    const p = entry.player;
    return (
      <Pressable
        key={p.id}
        onPress={onPress}
        disabled={busy}
        style={({ pressed }) => [styles.playerRow, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}, ${placeLabel(entry.place)}`}
      >
        <Avatar
          name={p.name}
          photoUrl={photoById[p.id]}
          size={34}
          backgroundColor={groupColor ? color : undefined}
          textColor={groupColor ? textOnColor(color) : undefined}
          borderColor={groupColor ? color : colors.borderStrong}
          borderWidth={groupColor ? 2 : 1}
        />
        <Text style={styles.playerName} numberOfLines={1}>
          {p.name}
        </Text>
        {p.isGoalkeeper || p.improvisedGoalkeeper ? (
          <Text style={styles.gkTag}>{p.isGoalkeeper ? 'goleiro' : 'no gol'}</Text>
        ) : null}
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </Pressable>
    );
  }

  function renderGroups(filter: (e: Entry) => boolean, onPick: (e: Entry) => void) {
    return groups.map((g) => {
      const entries = g.entries.filter(filter);
      if (entries.length === 0) return null;
      return (
        <View key={g.key} style={styles.group}>
          <View style={styles.groupHeader}>
            {g.color ? <TeamBadge name={g.title} color={g.color} size={20} /> : null}
            <Text style={styles.groupTitle}>{g.title}</Text>
            <Text style={styles.groupCount}>{entries.length}</Text>
          </View>
          {entries.map((e) => renderEntry(e, () => onPick(e), g.color))}
        </View>
      );
    });
  }

  let body: React.ReactNode;
  let title = 'Ajustar times';
  let subtitle = 'Toque em quem vai sair, trocar de time ou entrar.';

  if (selected && swapping) {
    title = `Trocar ${selected.player.name.split(' ')[0]} com…`;
    subtitle = 'Escolha quem entra no lugar dele.';
    body = renderGroups(
      (e) => e.player.id !== selected.player.id,
      (e) => apply({ action: 'SWAP', playerId: selected.player.id, otherPlayerId: e.player.id })
    );
  } else if (selected) {
    title = selected.player.name;
    subtitle = `Hoje: ${placeLabel(selected.place)}`;
    const moveTeams = pelada.teams.filter(
      (t) => !(selected.place.kind === 'TEAM' && selected.place.teamName === t.name)
    );
    body = (
      <View style={styles.actions}>
        <ActionButton
          icon="swap-horizontal"
          label="Trocar com outro jogador"
          description="Substituição: um sai e o outro entra no lugar"
          onPress={() => setSwapping(true)}
          disabled={busy}
        />
        {moveTeams.map((t) => (
          <ActionButton
            key={t.name}
            icon="arrow-forward-circle-outline"
            label={`Colocar no ${t.name}`}
            color={colorOf(t.name)}
            onPress={() => apply({ action: 'MOVE', playerId: selected.player.id, to: t.name })}
            disabled={busy}
          />
        ))}
        {selected.place.kind !== 'QUEUE' && (
          <ActionButton
            icon="list-outline"
            label="Mandar para o fim da fila"
            onPress={() => apply({ action: 'MOVE', playerId: selected.player.id, to: 'QUEUE' })}
            disabled={busy}
          />
        )}
        {selected.place.kind !== 'OUT' && (
          <ActionButton
            icon="exit-outline"
            label="Tirar do jogo"
            description="Machucou ou foi embora: sai de times e fila"
            destructive
            onPress={() => apply({ action: 'REMOVE', playerId: selected.player.id })}
            disabled={busy}
          />
        )}
      </View>
    );
  } else {
    body = renderGroups(() => true, (e) => setSelectedId(e.player.id));
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            {selected ? (
              <Pressable
                onPress={() => (swapping ? setSwapping(false) : reset())}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel="Voltar"
              >
                <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            {busy ? <ActivityIndicator color={colors.primary} /> : null}
            <Pressable onPress={close} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: spacing.md, gap: spacing.md }}>
            {body}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function ActionButton({
  icon,
  label,
  description,
  color,
  destructive,
  disabled,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  description?: string;
  color?: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.actionIcon, destructive && { backgroundColor: colors.errorSoft }]}>
        {color ? (
          <View style={[styles.colorDot, { backgroundColor: color }]} />
        ) : (
          <Ionicons name={icon} size={19} color={destructive ? colors.error : colors.textPrimary} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.actionLabel, destructive && { color: colors.error }]}>{label}</Text>
        {description ? <Text style={styles.actionDesc}>{description}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.md,
    },
    card: {
      width: '100%',
      maxWidth: 520,
      maxHeight: '90%',
      backgroundColor: colors.card,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.md,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    subtitle: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    group: { gap: 4 },
    groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
    groupTitle: { flex: 1, color: colors.textSecondary, fontSize: fonts.sizes.sm, fontWeight: '700' },
    groupCount: { color: colors.textMuted, fontSize: fonts.sizes.xs },
    playerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      minHeight: 48,
      paddingHorizontal: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },
    pressed: { backgroundColor: colors.surfaceLight },
    playerName: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md - 1, fontWeight: '600' },
    gkTag: { color: colors.info, fontSize: fonts.sizes.xs, fontWeight: '700' },
    actions: { gap: spacing.sm },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md - 4,
      minHeight: 56,
      padding: spacing.sm + 2,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionIcon: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    colorDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong },
    actionLabel: { color: colors.textPrimary, fontSize: fonts.sizes.md - 1, fontWeight: '600' },
    actionDesc: { color: colors.textSecondary, fontSize: fonts.sizes.xs },
  })
);
