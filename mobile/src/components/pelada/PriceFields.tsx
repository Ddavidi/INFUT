// Tres valores da pelada: avulso (diarista), goleiro e mensalista
import React from 'react';
import { View, Text, StyleSheet, Switch, Pressable } from 'react-native';
import { Input } from '../ui/Input';
import { colors, fonts, spacing, themed } from '../../constants/theme';
import { formatCurrencyInput, parseCurrency } from '../../utils/masks';

export interface PriceFieldsValue {
  diarista: string;
  goalkeeper: string;
  monthly: string;
  /** goleiro nao paga */
  goalkeepersExempt: boolean;
}

export const EMPTY_PRICES: PriceFieldsValue = { diarista: '', goalkeeper: '', monthly: '', goalkeepersExempt: true };

interface Props {
  value: PriceFieldsValue;
  onChange: (next: PriceFieldsValue) => void;
}

export function PriceFields({ value, onChange }: Props) {
  const set = (patch: Partial<PriceFieldsValue>) => onChange({ ...value, ...patch });
  return (
    <View>
      <Text style={styles.heading}>Valores</Text>
      <View style={styles.row}>
        <View style={styles.col}>
          <Input
            label="Avulso"
            prefix="R$"
            mask="currency"
            value={value.diarista}
            onChangeText={(diarista) => set({ diarista })}
            hint="Por pelada"
          />
        </View>
        <View style={styles.col}>
          <Input
            label="Goleiro"
            prefix="R$"
            mask="currency"
            value={value.goalkeeper}
            onChangeText={(goalkeeper) => set({ goalkeeper })}
            hint={value.goalkeepersExempt ? 'Goleiro isento' : 'Vazio = igual avulso/mensalista'}
            editable={!value.goalkeepersExempt}
            placeholder={value.goalkeepersExempt ? 'Isento' : undefined}
            style={value.goalkeepersExempt ? { opacity: 0.45 } : undefined}
          />
        </View>
        <View style={styles.col}>
          <Input
            label="Mensalista"
            prefix="R$"
            mask="currency"
            value={value.monthly}
            onChangeText={(monthly) => set({ monthly })}
            hint="Vazio = igual ao avulso"
          />
        </View>
      </View>
      <Pressable
        style={styles.exemptRow}
        onPress={() => set({ goalkeepersExempt: !value.goalkeepersExempt })}
        accessibilityRole="switch"
        accessibilityState={{ checked: value.goalkeepersExempt }}
        accessibilityLabel="Goleiro isento"
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.exemptTitle}>Goleiro isento</Text>
          <Text style={styles.exemptText}>
            {value.goalkeepersExempt
              ? 'Goleiros não pagam nesta pelada.'
              : 'Goleiro paga. Sem valor de goleiro, paga como avulso ou mensalista, conforme o tipo dele.'}
          </Text>
        </View>
        <Switch
          value={value.goalkeepersExempt}
          onValueChange={(v) => set({ goalkeepersExempt: v })}
          trackColor={{ true: colors.primary, false: colors.surfaceLight }}
          thumbColor="#FFFFFF"
          {...({ activeThumbColor: "#FFFFFF" } as any)}
        />
      </Pressable>
    </View>
  );
}

export function priceFieldsFromPelada(p: {
  price?: number | null;
  priceGoalkeeper?: number | null;
  priceMonthly?: number | null;
  goalkeepersExempt?: boolean;
}): PriceFieldsValue {
  const goalkeeper = p.priceGoalkeeper ?? null;
  return {
    diarista: formatCurrencyInput(p.price ?? null),
    goalkeeper: goalkeeper && goalkeeper > 0 ? formatCurrencyInput(goalkeeper) : '',
    monthly: formatCurrencyInput(p.priceMonthly ?? null),
    goalkeepersExempt: p.goalkeepersExempt ?? !(goalkeeper && goalkeeper > 0),
  };
}

export function priceFieldsToPayload(v: PriceFieldsValue) {
  const goalkeeper = parseCurrency(v.goalkeeper);
  return {
    price: parseCurrency(v.diarista),
    priceGoalkeeper: v.goalkeepersExempt ? 0 : goalkeeper && goalkeeper > 0 ? goalkeeper : null,
    priceMonthly: parseCurrency(v.monthly),
    goalkeepersExempt: v.goalkeepersExempt,
  };
}

const styles = themed(() => StyleSheet.create({
  heading: {
    color: colors.textSecondary,
    fontSize: fonts.sizes.xs,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  col: {
    flex: 1,
    minWidth: 120,
  },
  exemptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm + 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  exemptTitle: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
  exemptText: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, marginTop: 2 },
}));
