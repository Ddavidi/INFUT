// Chip de escolha de jogador (gol, assistencia, gol contra): foto na cor do time + nome
import React from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { textOnColor } from '../../utils/teamColors';

interface Props {
  name: string;
  photoUrl?: string | null;
  teamColor: string;
  selected: boolean;
  /** "goleiro", "no gol"... */
  tag?: string;
  /** cor de destaque quando selecionado (padrao: primaria) */
  tone?: 'primary' | 'error';
  onPress: () => void;
}

export function PlayerPickChip({ name, photoUrl, teamColor, selected, tag, tone = 'primary', onPress }: Props) {
  const accent = tone === 'error' ? colors.error : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && { borderColor: accent, backgroundColor: tone === 'error' ? colors.errorSoft : colors.primarySoft },
        pressed && !selected && styles.pressed,
      ]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={tag ? `${name}, ${tag}` : name}
    >
      <Avatar
        name={name}
        photoUrl={photoUrl}
        size={28}
        backgroundColor={teamColor}
        textColor={textOnColor(teamColor)}
        borderColor={teamColor}
        borderWidth={2}
      />
      <View style={styles.textCol}>
        <Text style={[styles.name, selected && { color: accent }]} numberOfLines={1}>
          {name}
        </Text>
        {tag ? <Text style={styles.tag}>{tag}</Text> : null}
      </View>
      {selected ? <Ionicons name="checkmark-circle" size={16} color={accent} /> : null}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 44,
      paddingLeft: 6,
      paddingRight: spacing.sm + 2,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      maxWidth: '100%',
    },
    pressed: { backgroundColor: colors.surfaceLight },
    textCol: { flexShrink: 1 },
    name: { color: colors.textPrimary, fontSize: fonts.sizes.sm, fontWeight: '600' },
    tag: { color: colors.info, fontSize: 10, fontWeight: '700' },
  })
);
