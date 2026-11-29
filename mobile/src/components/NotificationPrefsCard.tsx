// Escolher quais avisos receber (no sino e no celular)
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Switch, ActivityIndicator } from 'react-native';
import { colors, fonts, spacing, borderRadius, themed } from '../constants/theme';
import {
  NotificationCategory,
  NotificationPrefs,
  getNotificationPrefs,
  setNotificationPrefs,
} from '../services/notificationService';
import { showMessage } from '../utils/alerts';

const ROWS: { key: NotificationCategory; title: string; desc: string }[] = [
  { key: 'LIST', title: 'Lista e lembretes do dia', desc: 'Lista aberta, vaga liberada, saiu da espera, "hoje tem pelada"' },
  { key: 'GAME', title: 'Jogo começou', desc: 'Quando a pelada começa, para acompanhar o placar' },
  { key: 'VOTING', title: 'Votação e MVP', desc: 'Votação aberta e MVP revelado' },
  { key: 'PAYMENT', title: 'Meus pagamentos', desc: 'Pix confirmado e lembrete de Pix pendente' },
  { key: 'ORGANIZER', title: 'Pix para confirmar', desc: 'Para quem organiza: jogador avisou que pagou' },
];

export function NotificationPrefsCard() {
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);

  useEffect(() => {
    getNotificationPrefs()
      .then(setPrefs)
      .catch(() => showMessage('Notificações', 'Não foi possível carregar suas preferências.'));
  }, []);

  async function toggle(key: NotificationCategory, value: boolean) {
    if (!prefs) return;
    const prev = prefs;
    setPrefs({ ...prefs, [key]: value });
    try {
      setPrefs(await setNotificationPrefs({ [key]: value }));
    } catch {
      setPrefs(prev);
      showMessage('Notificações', 'Não foi possível salvar agora.');
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>O que você quer receber</Text>
      <Text style={styles.sub}>Vale para o sino e para o celular.</Text>
      {!prefs ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        ROWS.map((r) => (
          <View key={r.key} style={styles.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.rowTitle}>{r.title}</Text>
              <Text style={styles.rowDesc}>{r.desc}</Text>
            </View>
            <Switch
              value={prefs[r.key]}
              onValueChange={(v) => toggle(r.key, v)}
              trackColor={{ true: colors.primary, false: colors.surfaceLight }}
              thumbColor="#FFFFFF"
          {...({ activeThumbColor: "#FFFFFF" } as any)}
              accessibilityLabel={r.title}
            />
          </View>
        ))
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
    },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    sub: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, marginTop: -4 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    rowTitle: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
    rowDesc: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, marginTop: 2 },
  })
);
