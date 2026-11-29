// Conquistas do jogador, calculadas a partir das estatisticas do perfil
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';

export interface AchievementStats {
  totalGames: number;
  totalGoals: number;
  totalAssists: number;
  totalWins: number;
  mvpVotes: number;
  attendanceRate: number;
  organizedCount?: number;
}

interface Achievement {
  key: string;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  current: number;
  target: number;
}

export function buildAchievements(s: AchievementStats): Achievement[] {
  return [
    { key: 'estreia', title: 'Estreia', description: 'Jogou a primeira pelada', icon: 'football-outline', current: s.totalGames, target: 1 },
    { key: 'fiel', title: 'Fiel', description: '10 peladas jogadas', icon: 'calendar-outline', current: s.totalGames, target: 10 },
    { key: 'veterano', title: 'Veterano', description: '50 peladas jogadas', icon: 'medal-outline', current: s.totalGames, target: 50 },
    { key: 'primeiro-gol', title: 'Primeiro gol', description: 'Balançou a rede', icon: 'football', current: s.totalGoals, target: 1 },
    { key: 'artilheiro', title: 'Artilheiro', description: '25 gols marcados', icon: 'flame-outline', current: s.totalGoals, target: 25 },
    { key: 'garcom', title: 'Garçom', description: '10 assistências', icon: 'hand-left-outline', current: s.totalAssists, target: 10 },
    { key: 'vencedor', title: 'Vencedor', description: '20 vitórias', icon: 'trophy-outline', current: s.totalWins, target: 20 },
    { key: 'craque', title: 'Craque da galera', description: '5 votos de MVP', icon: 'star-outline', current: s.mvpVotes, target: 5 },
    {
      key: 'pontual',
      title: 'Sempre presente',
      description: '100% de assiduidade em 5+ jogos',
      icon: 'checkmark-done-outline',
      current: s.attendanceRate >= 100 ? Math.min(s.totalGames, 5) : 0,
      target: 5,
    },
    {
      key: 'organizador',
      title: 'Organizador',
      description: 'Criou uma pelada',
      icon: 'people-outline',
      current: s.organizedCount || 0,
      target: 1,
    },
  ];
}

export function Achievements({ stats }: { stats: AchievementStats }) {
  const list = buildAchievements(stats);
  const unlocked = list.filter((a) => a.current >= a.target).length;
  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Conquistas</Text>
        <Text style={styles.count}>
          {unlocked} de {list.length}
        </Text>
      </View>
      <View style={styles.grid}>
        {list.map((a) => {
          const done = a.current >= a.target;
          const pct = Math.min(100, Math.round((a.current / a.target) * 100));
          return (
            <View
              key={a.key}
              style={[styles.item, done && styles.itemDone]}
              accessibilityLabel={`${a.title}: ${done ? 'conquistada' : `${Math.min(a.current, a.target)} de ${a.target}`}`}
            >
              <View style={[styles.icon, done && styles.iconDone]}>
                <Ionicons name={done ? a.icon : 'lock-closed-outline'} size={18} color={done ? colors.gold : colors.textMuted} />
              </View>
              <Text style={[styles.itemTitle, !done && styles.itemTitleLocked]} numberOfLines={1}>
                {a.title}
              </Text>
              <Text style={styles.itemDesc} numberOfLines={2}>
                {a.description}
              </Text>
              {!done ? (
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%` }]} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      gap: spacing.sm + 2,
      marginBottom: spacing.md,
    },
    headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    count: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    item: {
      width: '31%',
      minWidth: 96,
      flexGrow: 1,
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
      gap: 3,
    },
    itemDone: { backgroundColor: colors.goldSoft },
    icon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    iconDone: { backgroundColor: colors.goldSoft },
    itemTitle: { color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '700' },
    itemTitleLocked: { color: colors.textSecondary },
    itemDesc: { color: colors.textMuted, fontSize: 11, lineHeight: 15 },
    track: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceLight, overflow: 'hidden', marginTop: 3 },
    fill: { height: '100%', backgroundColor: colors.primary },
  })
);
