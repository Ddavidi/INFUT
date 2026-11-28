// Etapa da pelada: Lista aberta -> Em jogo -> Pos-jogo
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fonts, spacing, themed } from '../../constants/theme';
import { PulseDot } from '../ui/Motion';

type Status = 'OPEN' | 'IN_PROGRESS' | 'FINISHED';

const STEPS: { key: Status; label: string }[] = [
  { key: 'OPEN', label: 'Lista aberta' },
  { key: 'IN_PROGRESS', label: 'Em jogo' },
  { key: 'FINISHED', label: 'Pós-jogo' },
];

function stepColor(key: Status) {
  if (key === 'IN_PROGRESS') return colors.error;
  if (key === 'FINISHED') return colors.gold;
  return colors.success;
}

export function LifecycleStepper({ status }: { status: Status }) {
  const currentIndex = STEPS.findIndex((s) => s.key === status);
  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel={`Etapa da pelada: ${STEPS[currentIndex]?.label ?? ''}`}
    >
      {STEPS.map((step, index) => {
        const isCurrent = index === currentIndex;
        const isDone = index < currentIndex;
        const color = isCurrent ? stepColor(step.key) : isDone ? colors.textMuted : colors.surfaceLight;
        return (
          <View key={step.key} style={styles.step}>
            <View style={[styles.bar, { backgroundColor: color }]} />
            <View style={styles.labelRow}>
              {isCurrent && step.key === 'IN_PROGRESS' ? <PulseDot color={colors.error} size={6} /> : null}
              <Text
                style={[
                  styles.label,
                  isCurrent && { color: stepColor(step.key), fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {step.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    step: {
      flex: 1,
      gap: 6,
    },
    bar: {
      height: 3,
      borderRadius: 2,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    label: {
      color: colors.textMuted,
      fontSize: fonts.sizes.xs,
      fontWeight: '600',
    },
  })
);
