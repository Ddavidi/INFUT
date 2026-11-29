// Cartao do jogador (estilo figurinha): foto, posicao, time do coracao, idolo e numeros
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';

export interface PlayerCardStats {
  totalGames: number;
  totalGoals: number;
  totalAssists: number;
  totalWins: number;
  mvpVotes: number;
  attendanceRate: number;
}

interface Props {
  name: string;
  photoUrl?: string | null;
  sport?: string | null;
  position?: string | null;
  favoriteTeam?: string | null;
  idol?: string | null;
  instagram?: string | null;
  region?: string | null;
  stats: PlayerCardStats;
}

export function PlayerCard({ name, photoUrl, sport, position, favoriteTeam, idol, instagram, region, stats }: Props) {
  const numbers = [
    { label: 'Jogos', value: stats.totalGames },
    { label: 'Gols', value: stats.totalGoals },
    { label: 'Assist.', value: stats.totalAssists },
    { label: 'Vitórias', value: stats.totalWins },
  ];
  return (
    <View style={styles.card} accessibilityLabel={`Cartão do jogador ${name}`}>
      <View style={styles.topRow}>
        <View style={styles.photoWrap}>
          <Avatar name={name} photoUrl={photoUrl} size={96} rounded borderColor={colors.primary} borderWidth={3} />
          {position ? (
            <View style={styles.positionTag}>
              <Text style={styles.positionText} numberOfLines={1}>
                {position}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          {sport ? <Text style={styles.sport}>{sport}</Text> : null}
          {favoriteTeam ? (
            <View style={styles.line}>
              <Ionicons name="heart" size={13} color={colors.error} />
              <Text style={styles.lineText} numberOfLines={1}>
                {favoriteTeam}
              </Text>
            </View>
          ) : null}
          {idol ? (
            <View style={styles.line}>
              <Ionicons name="star" size={13} color={colors.gold} />
              <Text style={styles.lineText} numberOfLines={1}>
                Ídolo: {idol}
              </Text>
            </View>
          ) : null}
          {instagram ? (
            <View style={styles.line}>
              <Ionicons name="logo-instagram" size={13} color={colors.textSecondary} />
              <Text style={styles.lineText} numberOfLines={1}>
                @{instagram.replace(/^@/, '')}
              </Text>
            </View>
          ) : null}
          {region ? (
            <View style={styles.line}>
              <Ionicons name="location-outline" size={13} color={colors.textSecondary} />
              <Text style={styles.lineText} numberOfLines={1}>
                {region}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.numbers}>
        {numbers.map((n) => (
          <View key={n.label} style={styles.number}>
            <Text style={styles.numberValue}>{n.value}</Text>
            <Text style={styles.numberLabel}>{n.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.footRow}>
        <View style={styles.footItem}>
          <Ionicons name="trophy" size={13} color={colors.gold} />
          <Text style={styles.footText}>
            {stats.mvpVotes} {stats.mvpVotes === 1 ? 'voto de MVP' : 'votos de MVP'}
          </Text>
        </View>
        <View style={styles.footItem}>
          <Ionicons name="checkmark-circle" size={13} color={colors.success} />
          <Text style={styles.footText}>Assiduidade {stats.attendanceRate}%</Text>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      gap: spacing.md,
      marginBottom: spacing.md,
    },
    topRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
    photoWrap: { alignItems: 'center' },
    positionTag: {
      marginTop: -10,
      maxWidth: 104,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: borderRadius.full,
      backgroundColor: colors.primary,
    },
    positionText: { color: colors.textInverse, fontSize: 11, fontWeight: '800' },
    info: { flex: 1, minWidth: 0, gap: 4 },
    name: {
      color: colors.textPrimary,
      fontFamily: fonts.display,
      fontSize: 28,
      fontWeight: '800',
      lineHeight: 30,
      letterSpacing: 0.2,
    },
    sport: { color: colors.textSecondary, fontSize: fonts.sizes.sm, fontWeight: '600', marginBottom: 2 },
    line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    lineText: { flex: 1, color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    numbers: {
      flexDirection: 'row',
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
      paddingVertical: spacing.sm + 2,
    },
    number: { flex: 1, alignItems: 'center', gap: 2 },
    numberValue: {
      color: colors.textPrimary,
      fontFamily: fonts.display,
      fontSize: 26,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    numberLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    footRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
    footItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    footText: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
  })
);
