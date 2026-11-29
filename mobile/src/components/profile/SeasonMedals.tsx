// Medalhas de temporada: artilheiro, garcom, craque, mais vitorias e presenca em cada pelada
import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { getMyMedals } from '../../services/userService';
import { SeasonMedal } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { AWARD_ICONS } from '../pelada/PeladaRankingPanel';

export function SeasonMedals() {
  const [medals, setMedals] = useState<SeasonMedal[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getMyMedals()
        .then((m) => active && setMedals(m))
        .catch(() => active && setMedals([]));
      return () => {
        active = false;
      };
    }, [])
  );

  if (medals === null) return null;
  const won = medals.filter((m) => !m.inProgress);
  const leading = medals.filter((m) => m.inProgress);

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Medalhas de temporada</Text>
        {won.length > 0 ? (
          <View style={styles.count}>
            <Ionicons name="medal" size={12} color={colors.gold} />
            <Text style={styles.countText}>{won.length}</Text>
          </View>
        ) : null}
      </View>

      {medals.length === 0 ? (
        <Text style={styles.empty}>
          Cada semestre é uma temporada. Termine como artilheiro, garçom ou craque da sua pelada para ganhar medalha aqui.
        </Text>
      ) : (
        <View style={{ gap: 6 }}>
          {[...leading, ...won].map((m) => {
            const def = AWARD_ICONS[m.kind];
            return (
              <View key={`${m.seriesId}-${m.seasonId}-${m.kind}`} style={[styles.row, m.inProgress && styles.rowLeading]}>
                <View style={[styles.medal, m.inProgress && styles.medalLeading]}>
                  {def.lib === 'mci' ? (
                    <MaterialCommunityIcons name={def.icon} size={18} color={m.inProgress ? colors.textSecondary : colors.gold} />
                  ) : (
                    <Ionicons name={def.icon} size={18} color={m.inProgress ? colors.textSecondary : colors.gold} />
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.medalTitle} numberOfLines={1}>
                    {m.title}
                    {m.shared ? <Text style={styles.muted}> (dividido)</Text> : null}
                  </Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {m.peladaTitle} · {m.seasonLabel} · {m.value} {m.unit}
                  </Text>
                </View>
                {m.inProgress ? (
                  <View style={styles.tag}>
                    <Text style={styles.tagText}>Liderando</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
          {leading.length > 0 ? (
            <Text style={styles.foot}>"Liderando" vira medalha quando o semestre terminar.</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm + 2,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    count: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: borderRadius.full,
      backgroundColor: colors.goldSoft,
    },
    countText: { color: colors.gold, fontWeight: '800', fontSize: 12 },
    empty: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 19 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },
    rowLeading: { borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
    medal: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.gold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    medalLeading: { backgroundColor: colors.surfaceLight, borderColor: colors.borderStrong },
    medalTitle: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.sm + 1 },
    muted: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, fontWeight: '500' },
    tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: borderRadius.full, backgroundColor: colors.primarySoft },
    tagText: { color: colors.primary, fontSize: 11, fontWeight: '800' },
    foot: { color: colors.textMuted, fontSize: 11 },
  })
);
