// Ranking da pelada: desta edicao (o dia) e geral (todas as edicoes da pelada)
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Pressable } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { getPeladaRanking } from '../../services/peladaService';
import { Pelada, PeladaRanking, PeladaRankingEntry } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';

type Scope = 'edition' | 'series';

interface Props {
  pelada: Pelada;
  currentUserId?: string;
}

export function PeladaRankingPanel({ pelada, currentUserId }: Props) {
  const [scope, setScope] = useState<Scope>(pelada.status === 'OPEN' ? 'series' : 'edition');
  const [data, setData] = useState<PeladaRanking | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getPeladaRanking(pelada.id)
      .then((r) => {
        if (active) {
          setData(r);
          setError(null);
        }
      })
      .catch((e: any) => {
        if (active) setError(e.response?.data?.error || 'Não foi possível carregar o ranking.');
      });
    return () => {
      active = false;
    };
  }, [pelada.id, pelada.syncVersion]);

  const list: PeladaRankingEntry[] = data ? (scope === 'edition' ? data.edition : data.series) : [];
  const hasGames = list.some((e) => e.goals > 0 || e.assists > 0 || e.ownGoals > 0 || e.wins > 0 || e.mvps > 0);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Ranking</Text>
        <View style={styles.segment} accessibilityRole="tablist">
          {(
            [
              { key: 'edition', label: 'Esta edição' },
              { key: 'series', label: 'Geral' },
            ] as { key: Scope; label: string }[]
          ).map((opt) => {
            const selected = scope === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setScope(opt.key)}
                style={[styles.segmentBtn, selected && styles.segmentBtnActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Text style={styles.subtitle}>
        {scope === 'edition'
          ? 'Gols, assistências e vitórias de hoje.'
          : `Somando todas as edições desta pelada${data ? ` (${data.editionsCount} encerradas)` : ''}.`}
      </Text>

      {!data && !error ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
      ) : error ? (
        <Text style={styles.empty}>{error}</Text>
      ) : !hasGames ? (
        <Text style={styles.empty}>
          {scope === 'edition'
            ? 'Ainda não tem gols nem vitórias nesta edição.'
            : 'O ranking aparece depois da primeira pelada jogada.'}
        </Text>
      ) : (
        <View style={styles.list}>
          <View style={styles.legend}>
            <Text style={[styles.legendText, { flex: 1 }]}>Jogador</Text>
            <Text style={styles.legendCol}>G</Text>
            <Text style={styles.legendCol}>A</Text>
            <Text style={styles.legendCol}>GC</Text>
            <Text style={styles.legendCol}>V</Text>
            {scope === 'series' ? <Text style={styles.legendCol}>J</Text> : null}
          </View>
          {list.map((e, i) => {
            const isMe = Boolean(currentUserId && e.userId === currentUserId);
            return (
              <View key={e.key} style={[styles.row, isMe && styles.rowMe]}>
                <Text style={[styles.pos, i === 0 && { color: colors.gold }]}>{i + 1}</Text>
                <Avatar
                  name={e.name}
                  photoUrl={e.photoUrl}
                  size={32}
                  borderColor={i === 0 ? colors.gold : colors.borderStrong}
                  borderWidth={i === 0 ? 2 : 1}
                />
                <View style={styles.nameCol}>
                  <Text style={styles.name} numberOfLines={1}>
                    {e.name}
                    {isMe ? <Text style={styles.me}> · você</Text> : null}
                  </Text>
                  {e.mvps > 0 ? (
                    <View style={styles.mvpRow}>
                      <Ionicons name="trophy" size={11} color={colors.gold} />
                      <Text style={styles.mvpText}>
                        {e.mvps} {e.mvps === 1 ? 'MVP' : 'MVPs'}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.statCol, styles.statStrong]}>{e.goals}</Text>
                <Text style={styles.statCol}>{e.assists}</Text>
                <Text style={[styles.statCol, e.ownGoals > 0 && { color: colors.error }]}>{e.ownGoals}</Text>
                <Text style={styles.statCol}>{e.wins}</Text>
                {scope === 'series' ? <Text style={styles.statCol}>{e.games}</Text> : null}
              </View>
            );
          })}
          <View style={styles.footRow}>
            <Ionicons name="football" size={11} color={colors.textMuted} />
            <Text style={styles.footText}>G gols</Text>
            <MaterialCommunityIcons name="shoe-cleat" size={11} color={colors.textMuted} />
            <Text style={styles.footText}>A assistências · GC gols contra · V vitórias{scope === 'series' ? ' · J jogos' : ''}</Text>
          </View>
        </View>
      )}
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
      marginBottom: spacing.md,
      gap: spacing.sm,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    subtitle: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    segment: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: borderRadius.md, backgroundColor: colors.surface },
    segmentBtn: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
    segmentBtnActive: { backgroundColor: colors.surfaceElevated },
    segmentText: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, fontWeight: '600' },
    segmentTextActive: { color: colors.textPrimary, fontWeight: '700' },
    empty: { color: colors.textSecondary, fontSize: fonts.sizes.sm, paddingVertical: spacing.md, textAlign: 'center' },
    list: { gap: 4, marginTop: spacing.xs },
    legend: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, paddingLeft: 58 },
    legendText: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    legendCol: { width: 28, textAlign: 'center', color: colors.textMuted, fontSize: 11, fontWeight: '700' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      paddingHorizontal: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },
    rowMe: { borderWidth: 1, borderColor: colors.primaryBorder },
    pos: { width: 18, textAlign: 'center', color: colors.textMuted, fontWeight: '800', fontSize: fonts.sizes.sm },
    nameCol: { flex: 1, minWidth: 0, gap: 1 },
    name: { color: colors.textPrimary, fontSize: fonts.sizes.sm + 1, fontWeight: '600' },
    me: { color: colors.textMuted, fontWeight: '500' },
    mvpRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    mvpText: { color: colors.gold, fontSize: 11, fontWeight: '700' },
    statCol: {
      width: 28,
      textAlign: 'center',
      color: colors.textSecondary,
      fontFamily: fonts.display,
      fontSize: 17,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    statStrong: { color: colors.textPrimary },
    footRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs, flexWrap: 'wrap' },
    footText: { color: colors.textMuted, fontSize: 11, marginRight: 6 },
  })
);
