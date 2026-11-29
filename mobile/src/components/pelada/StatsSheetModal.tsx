// Sumula do dia: ajuste de gols e assistencias por jogador, agrupado por time
import React, { useMemo, useState } from 'react';
import { Modal, View, Text, StyleSheet, Pressable, ScrollView, TextInput } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { TeamBadge } from './TeamBadge';
import { DrawnTeam, PeladaPlayer } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { textOnColor } from '../../utils/teamColors';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  visible: boolean;
  players: PeladaPlayer[];
  teams: DrawnTeam[];
  colorOf: (teamName: string) => string;
  photoById: Record<string, string | null | undefined>;
  teamPhotos?: Record<string, string>;
  busy: boolean;
  onChange: (player: PeladaPlayer, goals: number, assists: number, ownGoals: number) => void;
  onClose: () => void;
}

function Stepper({
  icon,
  value,
  label,
  disabled,
  onMinus,
  onPlus,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  disabled: boolean;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onMinus}
        disabled={disabled || value === 0}
        style={({ pressed }) => [styles.stepBtn, (disabled || value === 0) && styles.stepBtnDisabled, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Tirar ${label}`}
      >
        <Ionicons name="remove" size={16} color={colors.textPrimary} />
      </Pressable>
      <View style={styles.stepValue} accessibilityLabel={`${value} ${label}`}>
        {icon}
        <Text style={styles.stepNumber}>{value}</Text>
      </View>
      <Pressable
        onPress={onPlus}
        disabled={disabled}
        style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Somar ${label}`}
      >
        <Ionicons name="add" size={16} color={colors.textPrimary} />
      </Pressable>
    </View>
  );
}

export function StatsSheetModal({ visible, players, teams, colorOf, photoById, teamPhotos, busy, onChange, onClose }: Props) {
  const [search, setSearch] = useState('');
  useEscapeKey(visible, onClose);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (p: PeladaPlayer) => !q || p.displayName.toLowerCase().includes(q);
    const used = new Set<string>();
    const result: { key: string; title: string; color?: string; players: PeladaPlayer[] }[] = [];
    for (const team of teams) {
      const ids = new Set(team.players.map((p) => p.id));
      const list = players.filter((p) => ids.has(p.id) && match(p));
      list.forEach((p) => used.add(p.id));
      if (list.length > 0) result.push({ key: team.name, title: team.name, color: colorOf(team.name), players: list });
    }
    const rest = players.filter((p) => !used.has(p.id) && match(p));
    if (rest.length > 0) result.push({ key: 'rest', title: teams.length > 0 ? 'Fila e fora do jogo' : 'Jogadores', players: rest });
    return result;
  }, [players, teams, search, colorOf]);

  const totalGoals = players.reduce((n, p) => n + (p.goals || 0), 0);
  const totalAssists = players.reduce((n, p) => n + (p.assists || 0), 0);
  const totalOwn = players.reduce((n, p) => n + (p.ownGoals || 0), 0);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>Súmula do dia</Text>
              <Text style={styles.subtitle}>
                {totalGoals} {totalGoals === 1 ? 'gol' : 'gols'} · {totalAssists}{' '}
                {totalAssists === 1 ? 'assistência' : 'assistências'}
                {totalOwn > 0 ? ` · ${totalOwn} contra` : ''}. Os gols lançados no placar já entram aqui.
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Fechar súmula">
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar jogador"
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
              accessibilityLabel="Buscar jogador"
            />
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.sm }}>
            {groups.length === 0 ? (
              <Text style={styles.empty}>Marque os jogadores como presentes na chamada para lançar a súmula.</Text>
            ) : (
              groups.map((g) => (
                <View key={g.key} style={styles.group}>
                  <View style={styles.groupHeader}>
                    {g.color ? <TeamBadge name={g.title} color={g.color} photoUrl={teamPhotos?.[g.title]} size={22} /> : null}
                    <Text style={styles.groupTitle}>{g.title}</Text>
                  </View>
                  {g.players.map((p) => {
                    const color = g.color;
                    return (
                      <View key={p.id} style={styles.row}>
                        <Avatar
                          name={p.displayName}
                          photoUrl={photoById[p.id]}
                          size={36}
                          backgroundColor={color}
                          textColor={color ? textOnColor(color) : undefined}
                          borderColor={color || colors.borderStrong}
                          borderWidth={color ? 2 : 1}
                        />
                        <View style={styles.nameCol}>
                          <Text style={styles.name} numberOfLines={1}>
                            {p.displayName}
                          </Text>
                          <Text style={styles.meta}>
                            {p.isGoalkeeper ? 'Goleiro · ' : ''}
                            {p.wins} {p.wins === 1 ? 'vitória' : 'vitórias'}
                          </Text>
                        </View>
                        <View style={styles.steppers}>
                          <Stepper
                            icon={<Ionicons name="football" size={13} color={colors.textSecondary} />}
                            value={p.goals}
                            label="gol"
                            disabled={busy}
                            onMinus={() => onChange(p, Math.max(0, p.goals - 1), p.assists, p.ownGoals || 0)}
                            onPlus={() => onChange(p, p.goals + 1, p.assists, p.ownGoals || 0)}
                          />
                          <Stepper
                            icon={<MaterialCommunityIcons name="shoe-cleat" size={13} color={colors.textSecondary} />}
                            value={p.assists}
                            label="assistência"
                            disabled={busy}
                            onMinus={() => onChange(p, p.goals, Math.max(0, p.assists - 1), p.ownGoals || 0)}
                            onPlus={() => onChange(p, p.goals, p.assists + 1, p.ownGoals || 0)}
                          />
                          <Stepper
                            icon={<Ionicons name="football" size={13} color={colors.error} />}
                            value={p.ownGoals || 0}
                            label="gol contra"
                            disabled={busy}
                            onMinus={() => onChange(p, p.goals, p.assists, Math.max(0, (p.ownGoals || 0) - 1))}
                            onPlus={() => onChange(p, p.goals, p.assists, (p.ownGoals || 0) + 1)}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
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
      maxWidth: 560,
      maxHeight: '92%',
      backgroundColor: colors.card,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.md - 4,
    },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.xl, fontWeight: '800' },
    subtitle: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, lineHeight: 18 },
    closeBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm + 4,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    searchInput: { flex: 1, minHeight: 44, color: colors.textPrimary, fontSize: fonts.sizes.md - 1 },
    empty: { color: colors.textSecondary, fontSize: fonts.sizes.sm, textAlign: 'center', paddingVertical: spacing.lg },
    group: { gap: 6 },
    groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 2 },
    groupTitle: { color: colors.textSecondary, fontSize: fonts.sizes.sm, fontWeight: '700' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },
    nameCol: { flex: 1, minWidth: 110, gap: 1 },
    name: { color: colors.textPrimary, fontSize: fonts.sizes.md - 1, fontWeight: '600' },
    meta: { color: colors.textMuted, fontSize: fonts.sizes.xs },
    steppers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: borderRadius.md,
      backgroundColor: colors.surfaceLight,
      padding: 3,
      gap: 2,
    },
    stepBtn: {
      width: 32,
      height: 32,
      borderRadius: 8,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBtnDisabled: { opacity: 0.4 },
    pressed: { backgroundColor: colors.surfaceElevated },
    stepValue: { flexDirection: 'row', alignItems: 'center', gap: 3, minWidth: 38, justifyContent: 'center' },
    stepNumber: {
      color: colors.textPrimary,
      fontFamily: fonts.display,
      fontSize: 18,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
  })
);
