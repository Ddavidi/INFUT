// Ultima rotacao em formato visual: quem entrou (e de onde) e quem saiu de cada time, com fotos
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { TeamBadge } from './TeamBadge';
import { RotationRecord, RotationSource } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';

const SOURCE_LABEL: Record<RotationSource, string> = {
  QUEUE: 'da fila',
  POOL: 'sorteado',
  TEAM: 'outro time',
  OUTSIDE: 'chegou',
};

interface Props {
  rotation?: RotationRecord | null;
  /** texto antigo (chegada/saida na chamada, ajustes manuais) quando nao ha rotacao estruturada */
  summary?: string | null;
  photoById: Record<string, string | null | undefined>;
  colorOf: (teamName: string) => string;
  teamPhotos?: Record<string, string>;
}

function firstAndLast(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length <= 1 ? name : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function RotationCard({ rotation, summary, photoById, colorOf, teamPhotos }: Props) {
  if (!rotation && !summary) return null;

  if (!rotation || rotation.teams.length === 0) {
    return (
      <View style={styles.card}>
        <View style={styles.headRow}>
          <Ionicons name="swap-horizontal" size={16} color={colors.textSecondary} />
          <Text style={styles.label}>Última mudança</Text>
        </View>
        <Text style={styles.summary}>{rotation?.headline || summary}</Text>
      </View>
    );
  }

  return (
    <View style={styles.card} accessibilityLabel={`Última rotação: ${rotation.headline}`}>
      <View style={styles.headRow}>
        <Ionicons name="swap-horizontal" size={16} color={colors.textSecondary} />
        <Text style={styles.label}>Última rotação</Text>
      </View>
      <Text style={styles.headline}>{rotation.headline}</Text>

      {rotation.teams.map((team) => (
        <View key={team.name} style={styles.teamBlock}>
          <View style={styles.teamRow}>
            <TeamBadge name={team.name} color={colorOf(team.name)} photoUrl={teamPhotos?.[team.name]} size={22} />
            <Text style={styles.teamName}>{team.name}</Text>
          </View>

          {team.entered.length > 0 ? (
            <View style={styles.moveRow}>
              <View style={[styles.arrow, { backgroundColor: colors.successSoft }]}>
                <Ionicons name="arrow-forward" size={13} color={colors.success} />
              </View>
              <View style={styles.people}>
                {team.entered.map((p) => (
                  <View key={p.id} style={styles.person}>
                    <Avatar
                      name={p.name}
                      photoUrl={photoById[p.id]}
                      size={36}
                      backgroundColor={colorOf(team.name)}
                      borderColor={colorOf(team.name)}
                      borderWidth={2}
                    />
                    <Text style={styles.personName} numberOfLines={1}>
                      {firstAndLast(p.name)}
                    </Text>
                    <Text style={styles.personSource} numberOfLines={1}>
                      {p.goalkeeper ? 'goleiro' : SOURCE_LABEL[p.source]}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {team.left.length > 0 ? (
            <View style={styles.moveRow}>
              <View style={[styles.arrow, { backgroundColor: colors.errorSoft }]}>
                <Ionicons name="arrow-back" size={13} color={colors.error} />
              </View>
              <View style={styles.people}>
                {team.left.map((p) => (
                  <View key={p.id} style={[styles.person, styles.personOut]}>
                    <Avatar name={p.name} photoUrl={photoById[p.id]} size={30} borderColor={colors.borderStrong} />
                    <Text style={styles.personName} numberOfLines={1}>
                      {firstAndLast(p.name)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.md,
      padding: spacing.sm + 4,
      gap: spacing.sm,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    label: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, fontWeight: '600' },
    headline: { color: colors.textPrimary, fontSize: fonts.sizes.md - 1, fontWeight: '700' },
    summary: { color: colors.textPrimary, fontSize: fonts.sizes.sm, lineHeight: 20 },
    teamBlock: {
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
    },
    teamRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    teamName: { color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '700' },
    moveRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    arrow: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 6,
    },
    people: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    person: { width: 64, alignItems: 'center', gap: 2 },
    personOut: { opacity: 0.6 },
    personName: { color: colors.textPrimary, fontSize: 11, fontWeight: '600', maxWidth: 64 },
    personSource: { color: colors.textMuted, fontSize: 10 },
  })
);
