// Confirmar e-mail: codigo de 6 digitos enviado no cadastro
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/ui/Button';
import { colors, fonts, spacing, borderRadius, layout, themed } from '../../constants/theme';

export function VerifyEmailScreen() {
  const { user, verifyEmail, resendVerificationCode, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(60);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function submit(value = code) {
    if (value.length !== 6) {
      setError('Digite os 6 números do código.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await verifyEmail(value);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Não foi possível confirmar agora.');
      setCode('');
      inputRef.current?.focus();
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError(null);
    setInfo(null);
    try {
      await resendVerificationCode();
      setInfo('Mandamos um código novo. Confira também o spam.');
      setCooldown(60);
    } catch (e: any) {
      const msg = String(e.response?.data?.error || '');
      const wait = Number(e.response?.data?.waitMs || 0) || Number(/(\d+)s/.exec(msg)?.[1] || 0) * 1000;
      if (wait > 0) setCooldown(Math.ceil(wait / 1000));
      setError(e.response?.data?.error || 'Não foi possível reenviar agora.');
    }
  }

  function onChange(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setError(null);
    if (digits.length === 6) submit(digits);
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.icon}>
            <Ionicons name="mail-unread-outline" size={28} color={colors.primary} />
          </View>
          <Text style={styles.title}>Confirme seu e-mail</Text>
          <Text style={styles.text}>
            Mandamos um código de 6 números para{'\n'}
            <Text style={styles.email}>{user?.email}</Text>
          </Text>

          <TextInput
            ref={inputRef}
            value={code}
            onChangeText={onChange}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            autoFocus
            placeholder="000000"
            placeholderTextColor={colors.textMuted}
            style={[styles.code, error ? { borderColor: colors.error } : null, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
            accessibilityLabel="Código de confirmação"
          />
          {error ? <Text style={styles.error}>{error}</Text> : info ? <Text style={styles.info}>{info}</Text> : null}

          <Button title="Confirmar" onPress={() => submit()} loading={loading} disabled={code.length !== 6} />

          <TouchableOpacity
            onPress={resend}
            disabled={cooldown > 0}
            style={styles.link}
            accessibilityRole="button"
          >
            <Text style={[styles.linkText, cooldown > 0 && { color: colors.textMuted }]}>
              {cooldown > 0 ? `Reenviar código em ${cooldown}s` : 'Reenviar código'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={signOut} style={styles.link} accessibilityRole="button">
            <Text style={[styles.linkText, { color: colors.textSecondary }]}>Usar outro e-mail</Text>
          </TouchableOpacity>
          <Text style={styles.hint}>Não chegou? Procure por "INFUT" no spam ou nas promoções.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
    card: {
      width: '100%',
      maxWidth: layout.authMaxWidth,
      backgroundColor: colors.card,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.md,
      alignItems: 'stretch',
    },
    icon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
    },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.xl, fontWeight: '800', textAlign: 'center' },
    text: { color: colors.textSecondary, fontSize: fonts.sizes.sm + 1, textAlign: 'center', lineHeight: 21 },
    email: { color: colors.textPrimary, fontWeight: '700' },
    code: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: borderRadius.md,
      paddingVertical: 14,
      textAlign: 'center',
      fontFamily: fonts.display,
      fontSize: 34,
      fontWeight: '800',
      letterSpacing: 10,
      color: colors.textPrimary,
    },
    error: { color: colors.error, fontSize: fonts.sizes.sm, textAlign: 'center' },
    info: { color: colors.success, fontSize: fonts.sizes.sm, textAlign: 'center' },
    link: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
    linkText: { color: colors.primary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
    hint: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1, textAlign: 'center' },
  })
);
