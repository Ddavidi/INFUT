// Resposta rapida: "Voce vai?" com Vou / Vou no gol / Nao vou (aberto pelo link do aviso ou do WhatsApp)
import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  visible: boolean;
  title: string;
  whenLabel: string;
  location: string;
  current: 'CONFIRMED' | 'GOALKEEPER' | 'DECLINED' | 'WAITLIST' | null;
  busy: boolean;
  onAnswer: (answer: 'LINE' | 'GOALKEEPER' | 'DECLINED') => void;
  onClose: () => void;
}

export function QuickRsvpModal({ visible, title, whenLabel, location, current, busy, onAnswer, onClose }: Props) {
  useEscapeKey(visible, onClose);
  const options = [
    { key: 'LINE' as const, label: 'Vou', sub: 'na linha', icon: <Ionicons name="football" size={22} color={colors.success} />, active: current === 'CONFIRMED' || current === 'WAITLIST' },
    { key: 'GOALKEEPER' as const, label: 'Vou no gol', sub: 'goleiro', icon: <MaterialCommunityIcons name="hand-back-right" size={22} color={colors.gold} />, active: current === 'GOALKEEPER' },
    { key: 'DECLINED' as const, label: 'Não vou', sub: 'desta vez', icon: <Ionicons name="close-circle" size={22} color={colors.error} />, active: current === 'DECLINED' },
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.headRow}>
            <Text style={styles.eyebrow}>VOCÊ VAI?</Text>
            <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>
            {whenLabel} · {location}
          </Text>
          <View style={styles.options}>
            {options.map((o) => (
              <TouchableOpacity
                key={o.key}
                style={[styles.option, o.active && styles.optionActive]}
                disabled={busy}
                onPress={() => onAnswer(o.key)}
                accessibilityRole="button"
                accessibilityLabel={o.label}
                accessibilityState={{ selected: o.active }}
              >
                {o.icon}
                <Text style={styles.optionLabel}>{o.label}</Text>
                <Text style={styles.optionSub}>{o.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {busy ? <ActivityIndicator color={colors.primary} /> : null}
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
      maxWidth: 440,
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
    close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    title: { color: colors.textPrimary, fontFamily: fonts.display, fontSize: 26, fontWeight: '800' },
    meta: { color: colors.textSecondary, fontSize: fonts.sizes.sm },
    options: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
    option: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      paddingVertical: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.card,
    },
    optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    optionLabel: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.md },
    optionSub: { color: colors.textMuted, fontSize: 11 },
  })
);
