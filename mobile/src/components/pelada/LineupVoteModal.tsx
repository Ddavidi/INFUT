// Montar a "Selecao da pelada": toque numa posicao do campo e escolha o jogador
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableOpacity, ScrollView, TextInput, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { Avatar } from '../ui/Avatar';
import { LineupPitch, LineupSlotPlayer } from './LineupPitch';
import { PeladaPlayer } from '../../types';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  visible: boolean;
  formation: number[];
  candidates: PeladaPlayer[];
  initial: { goalkeeperId: string | null; lineIds: string[] } | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (vote: { goalkeeperId: string; lineIds: string[] }) => void;
}

function statsLine(p: PeladaPlayer) {
  const parts = [`${p.goals || 0}G`, `${p.assists || 0}A`, `${p.wins || 0}V`];
  return parts.join(' · ');
}

export function LineupVoteModal({ visible, formation, candidates, initial, saving, onClose, onSubmit }: Props) {
  const size = formation.reduce((a, b) => a + b, 0);
  const [gk, setGk] = useState<string | null>(null);
  const [line, setLine] = useState<(string | null)[]>([]);
  const [active, setActive] = useState<'gk' | number | null>('gk');
  const [search, setSearch] = useState('');
  useEscapeKey(visible, onClose);

  useEffect(() => {
    if (!visible) return;
    const ids = initial?.lineIds || [];
    setGk(initial?.goalkeeperId || null);
    setLine(Array.from({ length: size }, (_, i) => ids[i] || null));
    setActive(initial?.goalkeeperId ? (ids.length < size ? size - 1 : null) : 'gk');
    setSearch('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const byId = useMemo(() => new Map(candidates.map((p) => [p.id, p])), [candidates]);
  const toSlot = (id: string | null): LineupSlotPlayer | null => {
    const p = id ? byId.get(id) : null;
    return p ? { id: p.id, name: p.displayName, photoUrl: p.user?.photoUrl || null } : null;
  };

  // quantos de linha da para escolher (se tiver pouca gente, nao exige todos)
  const needed = Math.min(size, Math.max(0, candidates.length - 1));
  const filled = line.filter(Boolean).length;
  const complete = Boolean(gk) && filled >= needed && filled > 0;

  /** Coloca o jogador no espaco ativo; se ele ja estava em outro espaco, os dois trocam de lugar. */
  function place(playerId: string) {
    if (active === null) return;
    let nextGk = gk;
    const nextLine = [...line];
    const from: 'gk' | number | null = gk === playerId ? 'gk' : nextLine.indexOf(playerId) >= 0 ? nextLine.indexOf(playerId) : null;
    const occupant = active === 'gk' ? nextGk : nextLine[active];
    if (from !== null) {
      if (from === 'gk') nextGk = occupant;
      else nextLine[from] = occupant;
    }
    if (active === 'gk') nextGk = playerId;
    else nextLine[active] = playerId;
    setGk(nextGk);
    setLine(nextLine);
    setSearch('');
    // vai para o proximo espaco vazio, do ataque para a defesa
    if (!nextGk) setActive('gk');
    else {
      let empty = -1;
      for (let i = nextLine.length - 1; i >= 0; i--) if (!nextLine[i]) { empty = i; break; }
      setActive(empty >= 0 ? empty : null);
    }
  }

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = candidates.filter((p) => !q || p.displayName.toLowerCase().includes(q));
    const chosen = new Set([gk, ...line].filter(Boolean) as string[]);
    return [...base].sort((a, b) => {
      if (active === 'gk' && a.isGoalkeeper !== b.isGoalkeeper) return a.isGoalkeeper ? -1 : 1;
      if (chosen.has(a.id) !== chosen.has(b.id)) return chosen.has(a.id) ? 1 : -1;
      return (b.goals || 0) - (a.goals || 0) || (b.assists || 0) - (a.assists || 0) || (b.wins || 0) - (a.wins || 0);
    });
  }, [candidates, search, gk, line, active]);

  const activeLabel = active === 'gk' ? 'o goleiro' : active === null ? null : 'um jogador de linha';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Sua seleção da pelada</Text>
              <Text style={styles.sub}>Os melhores de hoje: 1 goleiro e {size} na linha. Você não entra na sua própria seleção.</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
            <LineupPitch
              formation={formation}
              goalkeeper={toSlot(gk)}
              line={line.map(toSlot)}
              activeSlot={active}
              onPressSlot={setActive}
              compact
            />

            {activeLabel ? (
              <View style={{ gap: spacing.sm }}>
                <Text style={styles.pickTitle}>Escolha {activeLabel}</Text>
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Buscar jogador"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.search, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                />
                {list.map((p) => {
                  const where = gk === p.id ? 'No gol' : line.includes(p.id) ? 'Na linha' : null;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.pick, where && styles.pickChosen]}
                      onPress={() => place(p.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Escolher ${p.displayName}`}
                    >
                      <Avatar name={p.displayName} photoUrl={p.user?.photoUrl} size={36} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.pickName} numberOfLines={1}>
                          {p.displayName}
                          {p.isGoalkeeper ? <Text style={styles.gkTag}>  goleiro</Text> : null}
                        </Text>
                        <Text style={styles.pickStats}>{statsLine(p)}</Text>
                      </View>
                      {where ? <Text style={styles.where}>{where}</Text> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.done}>Seleção completa. Toque em uma posição para trocar.</Text>
            )}
          </ScrollView>

          <TouchableOpacity
            style={[styles.primary, (!complete || saving) && { opacity: 0.5 }]}
            disabled={!complete || saving}
            onPress={() => gk && onSubmit({ goalkeeperId: gk, lineIds: line.filter(Boolean) as string[] })}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>
              {saving ? 'Enviando...' : complete ? 'Enviar minha seleção' : `Faltam ${(gk ? 0 : 1) + Math.max(0, needed - filled)}`}
            </Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
    sheet: {
      width: '100%',
      maxWidth: 520,
      maxHeight: '96%',
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm + 4,
    },
    headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    sub: { color: colors.textSecondary, fontSize: fonts.sizes.sm, marginTop: 2 },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    pickTitle: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.md },
    search: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: borderRadius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
      color: colors.textPrimary,
      fontSize: fonts.sizes.md - 1,
    },
    pick: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pickChosen: { opacity: 0.6 },
    pickName: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
    gkTag: { color: colors.gold, fontWeight: '700', fontSize: 11 },
    pickStats: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, marginTop: 1 },
    where: { color: colors.primary, fontWeight: '700', fontSize: 11 },
    done: { color: colors.textSecondary, fontSize: fonts.sizes.sm, textAlign: 'center', paddingVertical: spacing.sm },
    primary: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    primaryText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md },
  })
);
