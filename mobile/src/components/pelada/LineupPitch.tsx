// Campo da "Selecao da pelada": goleiro embaixo e linhas de jogadores ate o ataque,
// no mesmo visual do campo do ao vivo. Serve para montar a selecao (toque na posicao) e para o resultado.
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, LayoutChangeEvent } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';

const GRASS = '#3F9B4F';
const GRASS_DARK = '#388C47';
const LINE = 'rgba(255,255,255,0.55)';
const GOLD = '#FACC15';

export interface LineupSlotPlayer {
  id: string;
  name: string;
  photoUrl: string | null;
  /** votos recebidos (resultado) */
  votes?: number;
}

interface Props {
  /** jogadores por linha, da defesa para o ataque (ex.: [2, 1, 2]) */
  formation: number[];
  goalkeeper: LineupSlotPlayer | null;
  /** jogadores de linha na ordem dos espacos (defesa -> ataque); null = vazio */
  line: (LineupSlotPlayer | null)[];
  /** espaco selecionado para trocar ('gk' ou indice da linha) */
  activeSlot?: 'gk' | number | null;
  onPressSlot?: (slot: 'gk' | number) => void;
  /** mostra os votos de cada um (resultado) */
  showVotes?: boolean;
  /** campo mais baixo (para caber a lista de jogadores junto) */
  compact?: boolean;
  /** altura / largura do campo (sobrepoe o padrao) */
  ratio?: number;
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  const last = parts[parts.length - 1];
  return `${parts[0]} ${last.length > 1 ? `${last[0]}.` : last}`;
}

export function LineupPitch({ formation, goalkeeper, line, activeSlot, onPressSlot, showVotes, compact, ratio: ratioProp }: Props) {
  const [width, setWidth] = useState(0);
  const ratio = ratioProp ?? (compact ? 0.82 : 1.15);
  const height = width > 0 ? Math.round(width * ratio) : 0;
  const size = width > 0 ? Math.max(30, Math.min(compact ? 44 : 52, Math.round(width / (compact ? 10 : 7)))) : 44;
  const slotWidth = Math.max(56, Math.min(size + 28, Math.floor(width / Math.max(2, ...formation) - 4)));

  // indices dos espacos de cada linha (defesa primeiro)
  const rows: number[][] = [];
  let next = 0;
  for (const count of formation) {
    rows.push(Array.from({ length: count }, () => next++));
  }

  function slot(key: 'gk' | number, player: LineupSlotPlayer | null, isGk: boolean) {
    const active = activeSlot === key;
    const editable = Boolean(onPressSlot);
    const content = (
      <View style={[styles.slot, { width: slotWidth }]}>
        <View>
          {player ? (
            <Avatar
              name={player.name}
              photoUrl={player.photoUrl}
              size={size}
              rounded
              borderColor={active ? GOLD : isGk ? GOLD : '#FFFFFF'}
              borderWidth={active ? 4 : 3}
            />
          ) : (
            <View
              style={[
                styles.empty,
                { width: size, height: size, borderRadius: Math.round(size * 0.28) },
                active && { borderColor: GOLD, backgroundColor: 'rgba(250,204,21,0.25)' },
              ]}
            >
              <Ionicons name="add" size={Math.round(size * 0.5)} color="#FFFFFF" />
            </View>
          )}
          {isGk ? (
            <View style={[styles.badge, styles.gkBadge]}>
              <MaterialCommunityIcons name="hand-back-right" size={11} color="#111" />
            </View>
          ) : null}
          {showVotes && player?.votes ? (
            <View style={[styles.badge, styles.voteBadge]} accessibilityLabel={`${player.votes} votos`}>
              <Text style={styles.voteText}>{player.votes}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {player ? shortName(player.name) : isGk ? 'Goleiro' : 'Escolher'}
        </Text>
      </View>
    );
    if (!editable) return <View key={String(key)}>{content}</View>;
    return (
      <Pressable
        key={String(key)}
        onPress={() => onPressSlot!(key)}
        accessibilityRole="button"
        accessibilityLabel={
          player ? `${isGk ? 'Goleiro' : 'Linha'}: ${player.name}. Toque para trocar` : `Escolher ${isGk ? 'goleiro' : 'jogador de linha'}`
        }
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[styles.pitch, height ? { height } : { aspectRatio: 1 / ratio }]}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {Array.from({ length: 8 }).map((_, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: i % 2 === 0 ? GRASS : GRASS_DARK }} />
          ))}
        </View>
        <View style={[StyleSheet.absoluteFill, styles.lines]} pointerEvents="none">
          <View
            style={[
              styles.centerCircle,
              width ? { width: width * 0.3, height: width * 0.3, borderRadius: width * 0.15, marginLeft: -width * 0.15, top: -width * 0.15 } : null,
            ]}
          />
          <View style={styles.box} />
          <View style={styles.smallBox} />
        </View>

        {width > 0 ? (
          <View style={styles.layer}>
            {[...rows].reverse().map((row, idx) => (
              <View key={`r${idx}`} style={styles.row}>
                {row.map((i) => slot(i, line[i] || null, false))}
              </View>
            ))}
            <View style={styles.row}>{slot('gk', goalkeeper, true)}</View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { borderRadius: 14, overflow: 'hidden', backgroundColor: GRASS_DARK },
  pitch: { width: '100%', position: 'relative', overflow: 'hidden' },
  lines: { borderWidth: 2, borderTopWidth: 0, borderColor: LINE, marginHorizontal: 8, marginBottom: 8 },
  centerCircle: { position: 'absolute', left: '50%', borderWidth: 2, borderColor: LINE },
  box: {
    position: 'absolute',
    left: '22%',
    right: '22%',
    bottom: -2,
    height: '22%',
    borderWidth: 2,
    borderColor: LINE,
  },
  smallBox: {
    position: 'absolute',
    left: '36%',
    right: '36%',
    bottom: -2,
    height: '9%',
    borderWidth: 2,
    borderColor: LINE,
  },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, paddingVertical: 12, justifyContent: 'space-around' },
  row: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-start' },
  slot: { alignItems: 'center' },
  empty: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.8)',
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    marginTop: 3,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    maxWidth: '100%',
  },
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 3,
  },
  gkBadge: { left: -8, top: -6, backgroundColor: GOLD },
  voteBadge: { right: -8, top: -6, backgroundColor: '#111827' },
  voteText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});
