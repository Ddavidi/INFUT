// Resultado da votacao: revelacao do MVP + Selecao da semana, e o voto de cada um (aberto depois de fechar)
import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { LineupPitch, LineupSlotPlayer } from './LineupPitch';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { PeladaBallot } from '../../types';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface RevealProps {
  visible: boolean;
  mvp: { name: string; photoUrl: string | null; votes: number } | null;
  formation: number[];
  goalkeeper: LineupSlotPlayer | null;
  line: (LineupSlotPlayer | null)[];
  hasTeam: boolean;
  onClose: () => void;
  onSeeBallots?: () => void;
}

/** Janela que aparece quando a votacao fecha: MVP e Selecao da semana */
export function VotingRevealModal({ visible, mvp, formation, goalkeeper, line, hasTeam, onClose, onSeeBallots }: RevealProps) {
  useEscapeKey(visible, onClose);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <ScrollView contentContainerStyle={{ gap: spacing.md }} showsVerticalScrollIndicator={false}>
            <View style={styles.headRow}>
              <Text style={styles.eyebrow}>RESULTADO DA VOTAÇÃO</Text>
              <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {mvp ? (
              <View style={styles.mvp}>
                <View style={styles.mvpRing}>
                  <Avatar name={mvp.name} photoUrl={mvp.photoUrl} size={92} borderColor={colors.gold} borderWidth={4} />
                  <View style={styles.crown}>
                    <Ionicons name="trophy" size={16} color="#111" />
                  </View>
                </View>
                <Text style={styles.mvpLabel}>MVP DA PELADA</Text>
                <Text style={styles.mvpName}>{mvp.name}</Text>
                <Text style={styles.mvpVotes}>
                  {mvp.votes} {mvp.votes === 1 ? 'voto' : 'votos'}
                </Text>
              </View>
            ) : null}

            {hasTeam ? (
              <View style={{ gap: spacing.sm }}>
                <Text style={styles.section}>Seleção da semana</Text>
                <LineupPitch formation={formation} goalkeeper={goalkeeper} line={line} showVotes />
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.primary}
              onPress={() => {
                onClose();
                onSeeBallots?.();
              }}
              accessibilityRole="button"
            >
              <Ionicons name="people" size={18} color={colors.textInverse} />
              <Text style={styles.primaryText}>Ver o voto de cada um</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>Os votos de cada um ficam logo abaixo do resultado, no pós-jogo.</Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Lista com o voto de cada um: MVP e a selecao que montou */
export function BallotsCard({ ballots, formation }: { ballots: PeladaBallot[]; formation: number[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const size = formation.reduce((a, b) => a + b, 0);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Ionicons name="people-outline" size={18} color={colors.primary} />
        <Text style={styles.cardTitle}>Votos de cada um</Text>
        <Text style={styles.cardMeta}>{ballots.length}</Text>
      </View>
      <Text style={styles.cardText}>A votação fechou: agora dá para ver em quem cada um votou e a seleção que montou.</Text>
      {ballots.map((b) => {
        const expanded = open === b.voter.id;
        return (
          <View key={b.voter.id} style={styles.ballot}>
            <Pressable
              style={styles.ballotRow}
              onPress={() => b.lineup && setOpen(expanded ? null : b.voter.id)}
              accessibilityRole="button"
              accessibilityLabel={`Votos de ${b.voter.name}`}
              accessibilityState={{ expanded }}
            >
              <Avatar name={b.voter.name} photoUrl={b.voter.photoUrl} size={34} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.voter} numberOfLines={1}>
                  {b.voter.name}
                </Text>
                <View style={styles.mvpLine}>
                  <Ionicons name="trophy" size={12} color={colors.gold} />
                  {b.mvp ? (
                    <>
                      <Avatar name={b.mvp.name} photoUrl={b.mvp.photoUrl} size={16} />
                      <Text style={styles.mvpPick} numberOfLines={1}>
                        {b.mvp.name}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.muted}>não votou no MVP</Text>
                  )}
                </View>
              </View>
              {b.lineup ? (
                <View style={styles.toggle}>
                  <Ionicons name="shirt-outline" size={14} color={colors.primary} />
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary} />
                </View>
              ) : (
                <Text style={styles.muted}>sem seleção</Text>
              )}
            </Pressable>
            {expanded && b.lineup ? (
              <LineupPitch
                formation={formation}
                goalkeeper={b.lineup.goalkeeper}
                line={Array.from({ length: size }, (_, i) => b.lineup!.line[i] || null)}
                compact
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
    sheet: {
      width: '100%',
      maxWidth: 480,
      maxHeight: '96%',
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    eyebrow: { color: colors.gold, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    mvp: { alignItems: 'center', gap: 4, paddingVertical: spacing.sm },
    mvpRing: { padding: 6, borderRadius: 999, backgroundColor: colors.goldSoft },
    crown: {
      position: 'absolute',
      top: -4,
      right: -4,
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.gold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mvpLabel: { color: colors.gold, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.sm },
    mvpName: { color: colors.textPrimary, fontFamily: fonts.display, fontSize: 30, fontWeight: '800', textAlign: 'center' },
    mvpVotes: { color: colors.textSecondary, fontSize: fonts.sizes.sm },
    section: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    primary: {
      minHeight: 48,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md },
    hint: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, textAlign: 'center' },
    card: {
      backgroundColor: colors.card,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    cardTitle: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md + 1, fontWeight: '800' },
    cardMeta: { color: colors.textMuted, fontSize: fonts.sizes.sm },
    cardText: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 19 },
    ballot: { backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.sm, gap: spacing.sm },
    ballotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    voter: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
    mvpLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    mvpPick: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, flexShrink: 1 },
    muted: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1 },
    toggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
  })
);
