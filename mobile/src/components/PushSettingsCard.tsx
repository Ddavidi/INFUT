// Cartao "Notificacoes no celular": ativa/desativa o push deste aparelho
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../constants/theme';
import { showMessage } from '../utils/alerts';
import { sendTestPush } from '../services/notificationService';
import {
  PushState,
  disableWebPush,
  enableWebPush,
  getPushSupport,
  getWebPushState,
} from '../utils/webPush';

interface Props {
  /** Esconde o cartao quando o push ja esta ativo (uso no topo da lista de notificacoes) */
  hideWhenEnabled?: boolean;
}

export function PushSettingsCard({ hideWhenEnabled }: Props) {
  const support = getPushSupport();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setState(await getWebPushState());
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleEnable() {
    setBusy(true);
    try {
      await enableWebPush();
      await sendTestPush().catch(() => undefined);
      showMessage('Notificações ativadas', 'Mandamos um aviso de teste para este aparelho.');
    } catch (error: any) {
      showMessage('Notificações', error?.message || 'Não foi possível ativar agora.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    try {
      await disableWebPush();
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function handleTest() {
    setBusy(true);
    try {
      await sendTestPush();
      showMessage('Teste enviado', 'Se não chegar em alguns segundos, confira se o navegador pode mostrar notificações.');
    } catch {
      showMessage('Notificações', 'Não foi possível enviar o teste.');
    } finally {
      setBusy(false);
    }
  }

  if (state === null) return null;
  if (hideWhenEnabled && state === 'enabled') return null;
  if (support === 'native') {
    if (hideWhenEnabled) return null;
    return (
      <View style={styles.card}>
        <Header icon="notifications-outline" title="Notificações no celular" />
        <Text style={styles.body}>
          No app instalado pela loja os avisos chegam em breve. Por enquanto, eles ficam no sino da tela inicial.
        </Text>
      </View>
    );
  }

  const enabled = state === 'enabled';
  let body: string;
  if (support === 'needs-install') {
    body = 'No iPhone, os avisos só chegam com o INFUT instalado: Compartilhar → "Adicionar à Tela de Início", depois ative por lá.';
  } else if (support === 'unsupported') {
    body = 'Este navegador não recebe notificações. Os avisos continuam no sino da tela inicial.';
  } else if (state === 'denied') {
    body = 'As notificações estão bloqueadas para este site. Libere nas configurações do navegador e tente de novo.';
  } else if (enabled) {
    body = 'Ativas neste aparelho: lista aberta, jogo começando, Pix confirmado e votação do MVP.';
  } else {
    body = 'Receba no celular quando a lista abrir, o jogo começar, o Pix for confirmado e a votação abrir.';
  }

  const canEnable = support === 'supported' && state === 'disabled';

  return (
    <View style={[styles.card, enabled && styles.cardOn]}>
      <Header
        icon={enabled ? 'notifications' : 'notifications-outline'}
        title="Notificações no celular"
        badge={enabled ? 'Ativas' : undefined}
      />
      <Text style={styles.body}>{body}</Text>
      {busy ? (
        <ActivityIndicator color={colors.primary} style={{ alignSelf: 'flex-start' }} />
      ) : canEnable ? (
        <TouchableOpacity style={styles.primaryBtn} onPress={handleEnable} accessibilityRole="button">
          <Ionicons name="notifications" size={16} color={colors.textInverse} />
          <Text style={styles.primaryBtnText}>Ativar notificações</Text>
        </TouchableOpacity>
      ) : enabled ? (
        <View style={styles.row}>
          <TouchableOpacity style={styles.ghostBtn} onPress={handleTest} accessibilityRole="button">
            <Text style={styles.ghostBtnText}>Enviar teste</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ghostBtn} onPress={handleDisable} accessibilityRole="button">
            <Text style={[styles.ghostBtnText, { color: colors.textMuted }]}>Desativar</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

function Header({ icon, title, badge }: { icon: any; title: string; badge?: string }) {
  return (
    <View style={styles.headerRow}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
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
      gap: spacing.sm + 2,
    },
    cardOn: { borderColor: colors.primary },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    iconWrap: {
      width: 32,
      height: 32,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    badge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: borderRadius.full,
      backgroundColor: colors.primarySoft,
    },
    badgeText: { color: colors.primary, fontSize: fonts.sizes.xs, fontWeight: '800' },
    body: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 19 },
    row: { flexDirection: 'row', gap: spacing.sm },
    primaryBtn: {
      minHeight: 44,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
    },
    primaryBtnText: { color: colors.textInverse, fontWeight: '800', fontSize: fonts.sizes.md - 1 },
    ghostBtn: {
      minHeight: 40,
      paddingHorizontal: spacing.md,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ghostBtnText: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm },
  })
);
