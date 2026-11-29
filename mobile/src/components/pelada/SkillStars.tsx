// Nivel do jogador (1 a 5) para o sorteio equilibrado. Tocar na mesma estrela apaga e volta ao automatico.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setPlayerSkillRating } from '../../services/peladaService';
import { colors, fonts, themed } from '../../constants/theme';
import { showMessage } from '../../utils/alerts';

interface Props {
  peladaId: string;
  playerKey: string;
  playerName: string;
  rating: number | null | undefined;
  auto?: number;
  games?: number;
}

export function SkillStars({ peladaId, playerKey, playerName, rating, auto, games }: Props) {
  const [value, setValue] = useState<number | null>(rating ?? null);

  useEffect(() => {
    setValue(rating ?? null);
  }, [rating]);

  async function choose(n: number) {
    const next = value === n ? null : n;
    const prev = value;
    setValue(next);
    try {
      await setPlayerSkillRating(peladaId, playerKey, next);
    } catch {
      setValue(prev);
      showMessage('Nível', 'Não foi possível salvar o nível agora.');
    }
  }

  const shown = value ?? auto ?? 3;
  const autoText =
    games && games > 0 ? `auto ${auto?.toFixed(1)} em ${games} ${games === 1 ? 'jogo' : 'jogos'}` : 'sem jogos ainda';

  return (
    <View style={styles.row}>
      <Text style={styles.label}>Nível</Text>
      <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`Nível de ${playerName}`}>
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = n <= Math.round(shown);
          return (
            <Pressable
              key={n}
              onPress={() => choose(n)}
              hitSlop={4}
              style={styles.star}
              accessibilityRole="button"
              accessibilityLabel={`${n} ${n === 1 ? 'estrela' : 'estrelas'}${value === n ? ', toque para voltar ao automático' : ''}`}
            >
              <Ionicons
                name={filled ? 'star' : 'star-outline'}
                size={17}
                color={filled ? (value ? colors.gold : colors.textMuted) : colors.borderStrong}
              />
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.auto} numberOfLines={1}>
        {value ? 'definido por você' : autoText}
      </Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    label: { color: colors.textMuted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
    stars: { flexDirection: 'row' },
    star: { paddingHorizontal: 2, paddingVertical: 4 },
    auto: { color: colors.textMuted, fontSize: fonts.sizes.xs, flexShrink: 1 },
  })
);
