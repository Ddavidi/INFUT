// Abas sublinhadas (Jogo / Lista / Caixa / Historico; Partida / Campo / Fila / Chamada)
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { colors, fonts, spacing, themed } from '../../constants/theme';

export interface UnderlineTab<K extends string> {
  key: K;
  label: string;
  /** numero opcional ao lado do rotulo (ex.: tamanho da lista) */
  count?: number;
}

interface Props<K extends string> {
  tabs: UnderlineTab<K>[];
  active: K;
  onChange: (key: K) => void;
  accessibilityLabel?: string;
}

export function UnderlineTabs<K extends string>({ tabs, active, onChange, accessibilityLabel }: Props<K>) {
  return (
    <View style={styles.bar} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {tabs.map((tab) => {
        const selected = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            style={({ pressed }) => [styles.tab, pressed && !selected && styles.tabPressed]}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.count !== undefined ? `${tab.label} (${tab.count})` : tab.label}
          >
            <Text style={[styles.label, selected && styles.labelActive]} numberOfLines={1}>
              {tab.label}
              {tab.count !== undefined ? <Text style={styles.count}> {tab.count}</Text> : null}
            </Text>
            <View style={[styles.indicator, selected && styles.indicatorActive]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    tab: {
      flex: 1,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    tabPressed: {
      backgroundColor: colors.surfaceLight,
    },
    label: {
      color: colors.textMuted,
      fontSize: fonts.sizes.md - 1,
      fontWeight: '600',
      paddingBottom: spacing.sm + 2,
    },
    labelActive: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    count: {
      color: colors.textMuted,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    indicator: {
      alignSelf: 'stretch',
      marginHorizontal: spacing.sm,
      height: 2,
      borderRadius: 1,
      backgroundColor: 'transparent',
    },
    indicatorActive: {
      backgroundColor: colors.primary,
    },
  })
);
