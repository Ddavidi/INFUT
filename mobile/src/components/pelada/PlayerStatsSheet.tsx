// Perfil do jogador nesta pelada: numeros de todas as edicoes e medalhas da temporada
import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { PeladaRankingEntry, SeasonAward } from '../../types';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  visible: boolean;
  entry: PeladaRankingEntry | null;
  peladaTitle: string;
  seasonLabel?: string;
  awards: SeasonAward[];
  onClose: () => void;
}

export function PlayerStatsSheet({ visible, entry, peladaTitle, seasonLabel, awards, onClose }: Props) {
  useEscapeKey(visible, onClose);
  if (!entry) return null;
  const myAwards = awards.filter((a) => a.winners.some((w) => w.key === entry.key));
  const pm = entry.plusMinus || 0;
  const stats: { label: string; value: string | number; color?: string }[] = [
    { label: 'Peladas', value: entry.games },
    { label: 'Partidas', value: entry.matches || 0 },
    { label: 'Gols', value: entry.goals, color: colors.textPrimary },
    { label: 'Assistências', value: entry.assists },
    { label: 'Vitórias', value: entry.wins },
    { label: 'MVPs', value: entry.mvps, color: entry.mvps ? colors.gold : undefined },
    { label: 'Seleção da semana', value: entry.teamOfWeek || 0, color: entry.teamOfWeek ? colors.primary : undefined },
    { label: 'Sem sofrer gol', value: entry.cleanSheets || 0 },
    { label: 'Saldo +/-', value: pm > 0 ? `+${pm}` : pm, color: pm > 0 ? colors.success : pm < 0 ? colors.error : undefined },
    { label: 'Gols contra', value: entry.ownGoals, color: entry.ownGoals ? colors.error : undefined },
  ];
  const perGame = entry.games > 0 ? (entry.goals / entry.games).toFixed(1) : '0';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <ScrollView contentContainerStyle={{ gap: spacing.md }} showsVerticalScrollIndicator={false}>
            <View style={styles.headRow}>
              <Avatar name={entry.name} photoUrl={entry.photoUrl} size={64} borderColor={colors.primary} borderWidth={2} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {entry.name}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {peladaTitle} · {perGame} gols por pelada
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.grid}>
              {stats.map((s) => (
                <View key={s.label} style={styles.stat}>
                  <Text style={[styles.statValue, s.color ? { color: s.color } : null]}>{s.value}</Text>
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              ))}
            </View>

            {myAwards.length > 0 ? (
              <View style={{ gap: 6 }}>
                <Text style={styles.section}>Destaques {seasonLabel ? `· ${seasonLabel}` : ''}</Text>
                {myAwards.map((a) => (
                  <View key={a.kind} style={styles.award}>
                    <MaterialCommunityIcons name="medal" size={18} color={colors.gold} />
                    <Text style={styles.awardText}>
                      {a.title} · {a.value} {a.unit}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={styles.foot}>Somando todas as edições desta pelada. Partidas e defesa contam a partir das partidas registradas no ao vivo.</Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
    sheet: {
      width: '100%',
      maxWidth: 460,
      maxHeight: '92%',
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    name: { color: colors.textPrimary, fontFamily: fonts.display, fontSize: 24, fontWeight: '800' },
    sub: { color: colors.textSecondary, fontSize: fonts.sizes.sm },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    stat: {
      width: '31%',
      flexGrow: 1,
      backgroundColor: colors.card,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: spacing.sm + 2,
      alignItems: 'center',
      gap: 2,
    },
    statValue: { color: colors.textSecondary, fontFamily: fonts.display, fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
    statLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600', textAlign: 'center' },
    section: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.md },
    award: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.goldSoft,
    },
    awardText: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm },
    foot: { color: colors.textMuted, fontSize: 11 },
  })
);
