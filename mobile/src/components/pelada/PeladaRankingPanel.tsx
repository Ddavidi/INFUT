// Ranking da pelada: desta edicao (o dia), da temporada (semestre, com premios) e geral (todas as edicoes)
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Pressable, ScrollView } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { PlayerStatsSheet } from './PlayerStatsSheet';
import { getPeladaRanking } from '../../services/peladaService';
import { Pelada, PeladaRanking, PeladaRankingEntry, SeasonAward, SeasonAwardKind } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';

export type RankingScope = 'edition' | 'season' | 'series';
type Scope = RankingScope;

export const AWARD_ICONS: Record<SeasonAwardKind, { icon: any; lib: 'ion' | 'mci' }> = {
  TOP_SCORER: { icon: 'football', lib: 'ion' },
  TOP_ASSISTS: { icon: 'shoe-cleat', lib: 'mci' },
  MVP: { icon: 'trophy', lib: 'ion' },
  MOST_WINS: { icon: 'medal', lib: 'ion' },
  IRON_MAN: { icon: 'shield-checkmark', lib: 'ion' },
  WALL: { icon: 'shield', lib: 'ion' },
};

type View_ = 'attack' | 'defense';

const plus = (n: number) => (n > 0 ? `+${n}` : String(n));

/** "Pedro Marra Turra" -> "Pedro T." */
const shortName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return parts.length <= 1 ? name : `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

function AwardCard({ award }: { award: SeasonAward }) {
  const def = AWARD_ICONS[award.kind];
  const names = award.winners.map((w) => w.name.split(' ')[0]).join(' e ');
  return (
    <View style={styles.award}>
      <View style={styles.awardTop}>
        {def.lib === 'mci' ? (
          <MaterialCommunityIcons name={def.icon} size={14} color={colors.gold} />
        ) : (
          <Ionicons name={def.icon} size={14} color={colors.gold} />
        )}
        <Text style={styles.awardTitle} numberOfLines={1}>
          {award.kind === 'MVP' ? 'MVP' : award.title}
        </Text>
      </View>
      <View style={styles.awardWho}>
        <Avatar
          name={award.winners[0].name}
          photoUrl={award.winners[0].photoUrl}
          size={28}
          borderColor={colors.gold}
          borderWidth={1}
        />
        <Text style={styles.awardName} numberOfLines={2}>
          {names}
        </Text>
      </View>
      <Text style={styles.awardValue}>
        {award.value} {award.unit}
      </Text>
    </View>
  );
}

interface Props {
  pelada: Pelada;
  currentUserId?: string;
  /** quais recortes mostrar: a pelada mostra so a edicao; o grupo mostra temporada e geral */
  scopes?: Scope[];
}

const SCOPE_LABELS: Record<Scope, string> = { edition: 'Esta pelada', season: 'Temporada', series: 'Geral' };

export function PeladaRankingPanel({ pelada, currentUserId, scopes = ['edition', 'season', 'series'] }: Props) {
  const [scope, setScope] = useState<Scope>(scopes[0]);
  const [seasonId, setSeasonId] = useState<string | undefined>(undefined);
  const [view, setView] = useState<View_>('attack');
  const [profileKey, setProfileKey] = useState<string | null>(null);
  const [data, setData] = useState<PeladaRanking | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getPeladaRanking(pelada.id, seasonId)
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
  }, [pelada.id, pelada.syncVersion, seasonId]);

  const season = data?.season;
  const list: PeladaRankingEntry[] = data
    ? scope === 'edition'
      ? data.edition
      : scope === 'season'
        ? season?.entries || []
        : data.series
    : [];
  const showGames = scope !== 'edition';
  const defenseList = [...list]
    .filter((e) => (e.matches || 0) > 0)
    .sort(
      (a, b) =>
        (b.cleanSheets || 0) - (a.cleanSheets || 0) ||
        (b.plusMinus || 0) - (a.plusMinus || 0) ||
        (a.goalsConceded || 0) - (b.goalsConceded || 0) ||
        a.name.localeCompare(b.name)
    );
  const hasGames = list.some((e) => e.goals > 0 || e.assists > 0 || e.ownGoals > 0 || e.wins > 0 || e.mvps > 0);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Ranking</Text>
        {scopes.length > 1 ? (
        <View style={styles.segment} accessibilityRole="tablist">
          {scopes.map((key) => ({ key, label: SCOPE_LABELS[key] })).map((opt) => {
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
        ) : null}
      </View>
      <Text style={styles.subtitle}>
        {scope === 'edition'
          ? pelada.status === 'FINISHED' && pelada.votingStatus !== 'CLOSED'
            ? 'Gols, assistências e vitórias desta pelada. O MVP aparece quando a votação encerrar, e só então ela entra no ranking geral do grupo.'
            : 'Gols, assistências e vitórias desta pelada.'
          : scope === 'season'
            ? season
              ? `${season.label}${season.inProgress ? ' · em andamento' : ''} · ${season.editionsCount} ${season.editionsCount === 1 ? 'edição com votação encerrada' : 'edições com votação encerrada'}.`
              : 'Temporada por semestre.'
            : `Somando todas as peladas do grupo${data ? ` (${data.editionsCount} com votação encerrada)` : ''}. Cada pelada entra aqui quando a votação do MVP encerra.`}
      </Text>

      <View style={styles.viewRow} accessibilityRole="tablist">
        {(
          [
            { key: 'attack', label: 'Ataque', icon: 'football' },
            { key: 'defense', label: 'Defesa', icon: 'shield' },
          ] as { key: View_; label: string; icon: any }[]
        ).map((opt) => {
          const selected = view === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => setView(opt.key)}
              style={[styles.viewBtn, selected && styles.viewBtnActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Ionicons name={opt.icon} size={13} color={selected ? colors.primary : colors.textSecondary} />
              <Text style={[styles.viewText, selected && styles.viewTextActive]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {scope === 'season' && data?.seasons && data.seasons.length > 1 ? (
        <View style={styles.seasonRow}>
          {data.seasons.map((s) => {
            const selected = season?.id === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => setSeasonId(s.id)}
                style={[styles.seasonChip, selected && styles.seasonChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={s.label}
              >
                <Text style={[styles.seasonChipText, selected && styles.seasonChipTextActive]}>{s.shortLabel}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {scope === 'season' && season && season.awards.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.awardsRow}>
          {season.awards.map((a) => (
            <AwardCard key={a.kind} award={a} />
          ))}
        </ScrollView>
      ) : null}

      {!data && !error ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
      ) : error ? (
        <Text style={styles.empty}>{error}</Text>
      ) : !hasGames ? (
        <Text style={styles.empty}>
          {scope === 'edition'
            ? 'Ainda não tem gols nem vitórias nesta edição.'
            : scope === 'season'
              ? 'Nenhuma pelada jogada nesta temporada ainda.'
              : 'O ranking geral aparece quando a votação do MVP da primeira pelada encerrar.'}
        </Text>
      ) : view === 'defense' ? (
        defenseList.length === 0 ? (
          <Text style={styles.empty}>
            As estatísticas de defesa saem do placar de cada partida encerrada no ao vivo (contam a partir de agora).
          </Text>
        ) : (
          <View style={styles.list}>
            <View style={styles.legend}>
              <View style={styles.legendPos} />
              <View style={styles.legendAvatar} />
              <Text style={[styles.legendText, { flex: 1 }]}>Jogador</Text>
              <Text style={styles.legendColNarrow}>SG</Text>
              <Text style={styles.legendColNarrow}>GS</Text>
              <Text style={styles.legendColWide}>+/-</Text>
              <Text style={styles.legendColNarrow}>INV</Text>
              <Text style={styles.legendColNarrow}>J</Text>
            </View>
            {defenseList.map((e, i) => {
              const isMe = Boolean(currentUserId && e.userId === currentUserId);
              const isGk = (e.gkMatches || 0) * 2 >= (e.matches || 0) && (e.gkMatches || 0) > 0;
              const tags = [
                isGk ? `gol · ${e.gkCleanSheets || 0} SG` : null,
              ].filter(Boolean);
              return (
                <Pressable key={e.key} style={[styles.row, isMe && styles.rowMe]} onPress={() => setProfileKey(e.key)} accessibilityRole="button" accessibilityLabel={`Ver números de ${e.name}`}>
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
                      {shortName(e.name)}
                      {isMe ? <Text style={styles.me}> · você</Text> : null}
                    </Text>
                    {tags.length ? (
                      <Text style={styles.defTag} numberOfLines={1}>
                        {tags.join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.statColNarrow, styles.statStrong]}>{e.cleanSheets || 0}</Text>
                  <Text style={styles.statColNarrow}>{e.goalsConceded || 0}</Text>
                  <Text
                    style={[
                      styles.statColWide,
                      (e.plusMinus || 0) > 0 && { color: colors.success },
                      (e.plusMinus || 0) < 0 && { color: colors.error },
                    ]}
                  >
                    {plus(e.plusMinus || 0)}
                  </Text>
                  <Text style={styles.statColNarrow}>{e.bestUnbeaten || 0}</Text>
                  <Text style={styles.statColNarrow}>{e.matches || 0}</Text>
                </Pressable>
              );
            })}
            <View style={styles.footRow}>
              <Ionicons name="shield" size={11} color={colors.textMuted} />
              <Text style={styles.footText}>
                SG sem sofrer gol · GS gols sofridos · +/- saldo com ele em campo · INV maior sequência sem perder · J partidas jogadas
              </Text>
            </View>
          </View>
        )
      ) : (
        <View style={styles.list}>
          <View style={styles.legend}>
            <View style={styles.legendPos} />
            <View style={styles.legendAvatar} />
            <Text style={[styles.legendText, { flex: 1 }]}>Jogador</Text>
            <Text style={styles.legendColNarrow}>G</Text>
            <Text style={styles.legendColNarrow}>A</Text>
            <Text style={styles.legendColNarrow}>GC</Text>
            <Text style={styles.legendColNarrow}>V</Text>
            <Text style={styles.legendColNarrow}>J</Text>
            {showGames ? <Text style={styles.legendColNarrow}>PL</Text> : null}
          </View>
          {list.map((e, i) => {
            const isMe = Boolean(currentUserId && e.userId === currentUserId);
            return (
              <Pressable key={e.key} style={[styles.row, isMe && styles.rowMe]} onPress={() => setProfileKey(e.key)} accessibilityRole="button" accessibilityLabel={`Ver números de ${e.name}`}>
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
                <Text style={[styles.statColNarrow, styles.statStrong]}>{e.goals}</Text>
                <Text style={styles.statColNarrow}>{e.assists}</Text>
                <Text style={[styles.statColNarrow, e.ownGoals > 0 && { color: colors.error }]}>{e.ownGoals}</Text>
                <Text style={styles.statColNarrow}>{e.wins}</Text>
                <Text style={styles.statColNarrow}>{e.matches || 0}</Text>
                {showGames ? <Text style={styles.statColNarrow}>{e.games}</Text> : null}
              </Pressable>
            );
          })}
          <View style={styles.footRow}>
            <Ionicons name="football" size={11} color={colors.textMuted} />
            <Text style={styles.footText}>G gols</Text>
            <MaterialCommunityIcons name="shoe-cleat" size={11} color={colors.textMuted} />
            <Text style={styles.footText}>
              A assistências · GC gols contra · V vitórias · J partidas jogadas{showGames ? ' · PL peladas que foi' : ''}
            </Text>
          </View>
        </View>
      )}
      <PlayerStatsSheet
        visible={Boolean(profileKey)}
        entry={(data?.series || []).find((x) => x.key === profileKey) || list.find((x) => x.key === profileKey) || null}
        peladaTitle={pelada.title}
        seasonLabel={season?.label}
        awards={season?.awards || []}
        onClose={() => setProfileKey(null)}
      />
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
    legend: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, gap: spacing.sm },
    legendPos: { width: 18 },
    legendAvatar: { width: 32 },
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
    seasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    seasonChip: {
      minHeight: 30,
      paddingHorizontal: 10,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      justifyContent: 'center',
    },
    seasonChipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    seasonChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
    seasonChipTextActive: { color: colors.primary },
    awardsRow: { gap: spacing.sm, paddingVertical: 2 },
    award: {
      width: 136,
      padding: spacing.sm + 2,
      borderRadius: borderRadius.md,
      backgroundColor: colors.goldSoft,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    awardTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    awardTitle: { flex: 1, color: colors.gold, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.3 },
    awardWho: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    awardName: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '700' },
    awardValue: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
    viewRow: { flexDirection: 'row', gap: 6 },
    viewBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 30,
      paddingHorizontal: 12,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    viewBtnActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    viewText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
    viewTextActive: { color: colors.primary },
    legendColNarrow: { width: 24, textAlign: 'center', color: colors.textMuted, fontSize: 10, fontWeight: '700' },
    statColNarrow: {
      width: 24,
      textAlign: 'center',
      color: colors.textSecondary,
      fontFamily: fonts.display,
      fontSize: 16,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    legendColWide: { width: 30, textAlign: 'center', color: colors.textMuted, fontSize: 11, fontWeight: '700' },
    statColWide: {
      width: 30,
      textAlign: 'center',
      color: colors.textSecondary,
      fontFamily: fonts.display,
      fontSize: 17,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    defTag: { color: colors.textMuted, fontSize: 11 },
    footRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs, flexWrap: 'wrap' },
    footText: { color: colors.textMuted, fontSize: 11, marginRight: 6 },
  })
);
