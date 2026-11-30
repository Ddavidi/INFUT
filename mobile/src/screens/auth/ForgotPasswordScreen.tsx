// Esqueci minha senha: codigo no e-mail e senha nova
import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { colors, fonts, spacing, borderRadius, layout, themed } from '../../constants/theme';
import { forgotPassword, resetPassword } from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';

type Props = NativeStackScreenProps<any, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation, route }: Props) {
  const { applyAuthResponse } = useAuth();
  const [email, setEmail] = useState<string>((route.params as any)?.email || '');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function sendCode() {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Digite o e-mail da sua conta.');
      return;
    }
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setStep('code');
      setInfo('Se esse e-mail tiver conta no INFUT, mandamos um código de 6 números. Confira também o spam.');
    } catch (e: any) {
      setError(e.response?.data?.error || 'Não foi possível enviar agora.');
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) return setError('Digite os 6 números do código.');
    if (password.length < 6) return setError('A senha nova precisa ter pelo menos 6 caracteres.');
    if (password !== confirm) return setError('As senhas não são iguais.');
    setLoading(true);
    try {
      const response = await resetPassword(email.trim(), code.trim(), password);
      await applyAuthResponse(response);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Não foi possível trocar a senha agora.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} accessibilityRole="button" accessibilityLabel="Voltar">
            <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
            <Text style={styles.backText}>Voltar</Text>
          </TouchableOpacity>
          <View style={styles.icon}>
            <Ionicons name="key-outline" size={26} color={colors.primary} />
          </View>
          <Text style={styles.title}>Esqueci minha senha</Text>
          <Text style={styles.text}>
            {step === 'email'
              ? 'Digite o e-mail da sua conta. Vamos mandar um código para você criar uma senha nova.'
              : `Digite o código que chegou em ${email.trim()} e escolha a senha nova.`}
          </Text>

          <Input
            label="E-mail"
            placeholder="seu@email.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={step === 'email'}
          />
          {step === 'code' ? (
            <>
              <Input label="Código" placeholder="000000" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
              <Input label="Senha nova" placeholder="Mínimo 6 caracteres" value={password} onChangeText={setPassword} secureTextEntry />
              <Input label="Repita a senha nova" placeholder="Repita a senha" value={confirm} onChangeText={setConfirm} secureTextEntry />
            </>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : info ? <Text style={styles.info}>{info}</Text> : null}

          {step === 'email' ? (
            <Button title="Enviar código" onPress={sendCode} loading={loading} />
          ) : (
            <>
              <Button title="Salvar senha nova e entrar" onPress={save} loading={loading} />
              <Button title="Mandar outro código" onPress={sendCode} variant="ghost" />
            </>
          )}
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
      gap: spacing.sm,
    },
    back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', minHeight: 36 },
    backText: { color: colors.textPrimary, fontWeight: '700' },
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
    text: { color: colors.textSecondary, fontSize: fonts.sizes.sm + 1, textAlign: 'center', lineHeight: 21, marginBottom: spacing.sm },
    error: { color: colors.error, fontSize: fonts.sizes.sm, textAlign: 'center' },
    info: { color: colors.success, fontSize: fonts.sizes.sm, textAlign: 'center' },
  })
);
