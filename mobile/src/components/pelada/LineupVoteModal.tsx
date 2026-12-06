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
  /** texto pequeno acima do titulo (ex.: "Passo 2 de 2") */
  stepLabel?: string;
  /** texto do botao final quando completo */
  submitLabel?: string;
}

const PITCH_RATIO = 1.55;

/** "Pedro Marra Turra" -> "Pedro T." */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function statsLine(p: PeladaPlayer) {
  const parts = [`${p.goals || 0}G`, `${p.assists || 0}A`, `${p.wins || 0}V`];
  return parts.join(' · ');
}

export function LineupVoteModal({ visible, formation, candidates, initial, saving, onClose, onSubmit, stepLabel, submitLabel }: Props) {
  const size = formation.reduce((a, b) => a + b, 0);
  const [gk, setGk] = useState<string | null>(null);
  const [line, setLine] = useState<(string | null)[]>([]);
  const [active, setActive] = useState<'gk' | number | null>('gk');
  const [search, setSearch] = useState('');
  const [bodyWidth, setBodyWidth] = useState(0);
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
      return a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' });
    });
  }, [candidates, search, gk, line, active]);

  const activeLabel = active === 'gk' ? 'o goleiro' : active === null ? null : 'um jogador de linha';

  // campo de um lado e jogadores do outro
  const GAP = 10;
  const pitchWidth = bodyWidth > 0 ? Math.round((bodyWidth - GAP) * 0.53) : 0;
  const pitchHeight = Math.round(pitchWidth * PITCH_RATIO);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              {stepLabel ? <Text style={styles.step}>{stepLabel}</Text> : null}
              <Text style={styles.title}>Sua seleção da pelada</Text>
              <Text style={styles.sub}>Os melhores de hoje: 1 goleiro e {size} na linha. Você não entra na sua própria seleção.</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <View
            style={{ flexShrink: 1, gap: spacing.sm }}
            onLayout={(e) => setBodyWidth(e.nativeEvent.layout.width)}
          >
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar jogador"
              placeholderTextColor={colors.textMuted}
              style={[styles.search, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
            />
            <View style={styles.split}>
              <View style={{ width: pitchWidth }}>
                <LineupPitch
                  formation={formation}
                  goalkeeper={toSlot(gk)}
                  line={line.map(toSlot)}
                  activeSlot={active}
                  onPressSlot={setActive}
                  ratio={PITCH_RATIO}
                />
              </View>
              <View style={[styles.side, { height: pitchHeight || undefined }]}>
                <Text style={styles.sideTitle} numberOfLines={2}>
                  {activeLabel ? `Escolha ${activeLabel}` : 'Completa! Toque numa posição para trocar'}
                </Text>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
                  {list.map((p) => {
                    const where = gk === p.id ? 'gol' : line.includes(p.id) ? 'linha' : null;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.pick, where && styles.pickChosen, !activeLabel && { opacity: 0.6 }]}
                        disabled={!activeLabel}
                        onPress={() => place(p.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Escolher ${p.displayName}`}
                      >
                        <View>
                          <Avatar name={p.displayName} photoUrl={p.user?.photoUrl} size={30} />
                          {where ? (
                            <View style={styles.check}>
                              <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                            </View>
                          ) : null}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.pickName} numberOfLines={1}>
                            {shortName(p.displayName)}
                          </Text>
                          <Text style={styles.pickStats} numberOfLines={1}>
                            {p.isGoalkeeper ? 'goleiro · ' : ''}
                            {statsLine(p)}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                  {list.length === 0 ? <Text style={styles.pickStats}>Ninguém com esse nome.</Text> : null}
                </ScrollView>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primary, (!complete || saving) && { opacity: 0.5 }]}
            disabled={!complete || saving}
            onPress={() =>
              gk &&
              onSubmit({
                goalkeeperId: gk,
                lineIds: line.filter(Boolean) as string[],
              })
            }
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>
              {saving ? 'Enviando...' : complete ? submitLabel || 'Enviar minha seleção' : `Faltam ${(gk ? 0 : 1) + Math.max(0, needed - filled)}`}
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
      maxWidth: 640,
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
    step: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.5, marginBottom: 2 },
    sub: { color: colors.textSecondary, fontSize: fonts.sizes.sm, marginTop: 2 },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    pickTitle: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.md },
    split: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    side: { flex: 1, minWidth: 0, gap: 6 },
    sideTitle: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.sm },
    check: {
      position: 'absolute',
      right: -3,
      bottom: -3,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.primary,
      borderWidth: 2,
      borderColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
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
      gap: spacing.sm,
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderRadius: borderRadius.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pickChosen: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
    pickName: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm },
    gkTag: { color: colors.gold, fontWeight: '700', fontSize: 11 },
    pickStats: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, marginTop: 1 },
    where: { color: colors.primary, fontWeight: '700', fontSize: 11 },
    done: { color: colors.textSecondary, fontSize: fonts.sizes.sm, textAlign: 'center', paddingVertical: spacing.sm },
    primary: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    primaryText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md },
  })
);
