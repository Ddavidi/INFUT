// Automacoes da pelada: lembrete do Pix, lista da proxima semana e votacao do MVP fechando sozinhas
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableOpacity, Switch, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { updatePeladaGameConfig } from '../../services/peladaService';
import { AutomationConfig, Pelada } from '../../types';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { showMessage } from '../../utils/alerts';

interface Props {
  visible: boolean;
  pelada: Pelada;
  onClose: () => void;
  onSaved: (p: Pelada) => void;
}

export const DEFAULT_AUTOMATION: AutomationConfig = { nextListDaysBefore: 0, closeVotingHours: 0, paymentReminder: false, rsvpReminder: true };

const LIST_OPTIONS = [
  { value: 0, label: 'Desligado' },
  { value: 1, label: '1 dia antes' },
  { value: 2, label: '2 dias antes' },
  { value: 3, label: '3 dias antes' },
  { value: 5, label: '5 dias antes' },
  { value: 6, label: '6 dias antes' },
];

const VOTING_OPTIONS = [
  { value: 0, label: 'Desligado' },
  { value: 6, label: '6 horas' },
  { value: 12, label: '12 horas' },
  { value: 24, label: '24 horas' },
  { value: 48, label: '48 horas' },
];

export function AutomationModal({ visible, pelada, onClose, onSaved }: Props) {
  const initial = { ...DEFAULT_AUTOMATION, ...(pelada.gameConfig?.automation || {}) };
  const [value, setValue] = useState<AutomationConfig>(initial);
  const [saving, setSaving] = useState(false);
  useEscapeKey(visible, onClose);

  useEffect(() => {
    if (visible) setValue({ ...DEFAULT_AUTOMATION, ...(pelada.gameConfig?.automation || {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const recurring = Boolean(pelada.isRecurring);
  const changed = JSON.stringify(value) !== JSON.stringify(initial);

  async function save() {
    setSaving(true);
    try {
      const updated = await updatePeladaGameConfig(pelada.id, { automation: value });
      onSaved(updated);
      onClose();
    } catch (e: any) {
      showMessage('Automações', e.response?.data?.error || 'Não foi possível salvar agora.');
    } finally {
      setSaving(false);
    }
  }

  function Chips({ options, selected, onChange, disabled }: { options: { value: number; label: string }[]; selected: number; onChange: (v: number) => void; disabled?: boolean }) {
    return (
      <View style={styles.chips}>
        {options.map((o) => {
          const active = o.value === selected;
          return (
            <Pressable
              key={o.value}
              disabled={disabled}
              onPress={() => onChange(o.value)}
              style={[styles.chip, active && styles.chipActive, disabled && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.headRow}>
            <Text style={styles.title}>Automações</Text>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.sub}>O INFUT faz sozinho o que você faz toda semana. Tudo roda às 9h e vale para as próximas edições.</Text>

          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: spacing.md }}>
            <View style={styles.block}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.blockTitle}>Lembrar quem não respondeu</Text>
                  <Text style={styles.blockText}>
                    Quem ainda não marcou Vou, Goleiro ou Não vou recebe um aviso 2 dias antes e no dia do jogo, com
                    resposta em um toque.
                  </Text>
                </View>
                <Switch
                  value={value.rsvpReminder !== false}
                  onValueChange={(v) => setValue((s) => ({ ...s, rsvpReminder: v }))}
                  trackColor={{ true: colors.primary, false: colors.surfaceLight }}
                  thumbColor="#FFFFFF"
                  {...({ activeThumbColor: '#FFFFFF' } as any)}
                  accessibilityLabel="Lembrar quem não respondeu"
                />
              </View>
            </View>

            <View style={styles.block}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.blockTitle}>Lembrete do Pix</Text>
                  <Text style={styles.blockText}>
                    Quem confirmou e está "Pendente" recebe um aviso no dia seguinte ao jogo e de novo 3 dias depois.
                  </Text>
                </View>
                <Switch
                  value={value.paymentReminder}
                  onValueChange={(v) => setValue((s) => ({ ...s, paymentReminder: v }))}
                  trackColor={{ true: colors.primary, false: colors.surfaceLight }}
                  thumbColor="#FFFFFF"
          {...({ activeThumbColor: "#FFFFFF" } as any)}
                  accessibilityLabel="Lembrete automático do Pix"
                />
              </View>
            </View>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Abrir a lista da próxima semana</Text>
              <Text style={styles.blockText}>
                {recurring
                  ? 'Depois que a pelada for encerrada, a próxima edição abre sozinha e todo mundo é avisado.'
                  : 'Só para peladas recorrentes. Ative a recorrência em "Dados, valores e Pix".'}
              </Text>
              <Chips
                options={LIST_OPTIONS}
                selected={value.nextListDaysBefore}
                disabled={!recurring}
                onChange={(v) => setValue((s) => ({ ...s, nextListDaysBefore: v }))}
              />
            </View>

            <View style={styles.block}>
              <Text style={styles.blockTitle}>Fechar a votação do MVP</Text>
              <Text style={styles.blockText}>Revela o MVP sozinho depois desse tempo do fim da pelada.</Text>
              <Chips
                options={VOTING_OPTIONS}
                selected={value.closeVotingHours}
                onChange={(v) => setValue((s) => ({ ...s, closeVotingHours: v as AutomationConfig['closeVotingHours'] }))}
              />
            </View>
          </ScrollView>

          <TouchableOpacity
            style={[styles.primary, (!changed || saving) && { opacity: 0.5 }]}
            disabled={!changed || saving}
            onPress={save}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator color={colors.textInverse} /> : <Text style={styles.primaryText}>Salvar</Text>}
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
    sheet: {
      width: '100%',
      maxWidth: 480,
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm + 4,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    sub: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 19 },
    block: { backgroundColor: colors.card, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
    rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    blockTitle: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    blockText: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 19 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      minHeight: 36,
      paddingHorizontal: 12,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      justifyContent: 'center',
    },
    chipActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    chipText: { color: colors.textSecondary, fontWeight: '700', fontSize: fonts.sizes.sm },
    chipTextActive: { color: colors.primary },
    primary: { minHeight: 48, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    primaryText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md },
  })
);
