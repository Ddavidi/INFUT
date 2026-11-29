// Cartao de um time: escudo/cor, sequencia de vitorias e jogadores com foto
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Avatar } from '../ui/Avatar';
import { TeamBadge } from './TeamBadge';
import { DrawnTeam, DrawnTeamPlayer } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { textOnColor, withAlpha } from '../../utils/teamColors';

interface Props {
  team: DrawnTeam;
  color: string;
  photo?: string;
  photoById: Record<string, string | null | undefined>;
  maxConsecutiveWins?: number;
  /** Mostra o nivel do time (sorteio equilibrado), so antes da primeira partida */
  showStrength?: boolean;
  style?: object;
}

function roleLabel(p: DrawnTeamPlayer) {
  if (p.isGoalkeeper) return 'goleiro';
  if (p.improvisedGoalkeeper) return 'no gol (improvisado)';
  return p.position || '';
}

export function TeamRosterCard({ team, color, photo, photoById, maxConsecutiveWins, showStrength, style }: Props) {
  const ordered = [
    ...team.players.filter((p) => p.isGoalkeeper || p.improvisedGoalkeeper),
    ...team.players.filter((p) => !p.isGoalkeeper && !p.improvisedGoalkeeper),
  ];
  const wins = team.consecutiveWins || 0;
  const atLimit = Boolean(maxConsecutiveWins && maxConsecutiveWins > 0 && wins >= maxConsecutiveWins);

  return (
    <View style={[styles.card, { borderColor: withAlpha(color, 0.45) }, style]}>
      <View style={[styles.header, { backgroundColor: withAlpha(color, 0.14) }]}>
        <TeamBadge name={team.name} color={color} photoUrl={photo} size={30} />
        <Text style={styles.teamName} numberOfLines={1}>
          {team.name}
        </Text>
        {wins > 0 ? (
          <View style={[styles.streak, { backgroundColor: atLimit ? colors.warningSoft : colors.goldSoft }]}>
            <Text style={[styles.streakText, { color: atLimit ? colors.warning : colors.gold }]}>
              {wins} {wins === 1 ? 'vitória' : 'vitórias'}
            </Text>
          </View>
        ) : null}
        {showStrength && typeof team.strength === 'number' ? (
          <View style={styles.strength} accessibilityLabel={`Nível do time ${team.strength.toFixed(1)}`}>
            <Text style={styles.strengthText}>nível {team.strength.toFixed(1)}</Text>
          </View>
        ) : null}
        <Text style={styles.count}>{team.players.length}</Text>
      </View>
      <View style={styles.list}>
        {ordered.map((p) => (
          <View key={p.id} style={styles.row}>
            <Avatar
              name={p.name}
              photoUrl={photoById[p.id]}
              size={30}
              backgroundColor={color}
              textColor={textOnColor(color)}
              borderColor={color}
              borderWidth={2}
            />
            <Text style={styles.name} numberOfLines={1}>
              {p.name}
            </Text>
            {roleLabel(p) ? (
              <Text
                style={[
                  styles.role,
                  (p.isGoalkeeper || p.improvisedGoalkeeper) && { color: colors.info, fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {roleLabel(p)}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      borderWidth: 1,
      borderRadius: borderRadius.md,
      overflow: 'hidden',
      backgroundColor: colors.surface,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm,
    },
    teamName: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md - 1, fontWeight: '700' },
    streak: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: borderRadius.full },
    streakText: { fontSize: 11, fontWeight: '700' },
    strength: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surfaceLight },
    strengthText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
    count: { color: colors.textMuted, fontSize: fonts.sizes.xs, fontWeight: '700' },
    list: { padding: spacing.sm, gap: 6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 34 },
    name: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.sm },
    role: { color: colors.textMuted, fontSize: fonts.sizes.xs, maxWidth: 130 },
  })
);
