// Caixa do mes: soma todas as edicoes do mes (avulsos por jogo, mensalista uma vez) e mostra quem deve
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, TextInput, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { addPeladaExpense, deletePeladaExpense, getMonthlyCash } from '../../services/peladaService';
import { showConfirm, showMessage } from '../../utils/alerts';
import { maskCurrency, parseCurrency } from '../../utils/masks';
import { MonthlyCash, PaymentStatus } from '../../types';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { formatBRL } from '../../utils/masks';
import { shareOrCopyText } from '../../utils/inviteLink';

interface Props {
  peladaId: string;
  peladaTitle: string;
  pixKey?: string | null;
  /** muda quando a pelada sincroniza, para recarregar */
  syncVersion?: string | number;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const STATUS_LABEL: Record<PaymentStatus, string> = {
  PAID: 'Pago',
  WAITING_CONFIRMATION: 'Em análise',
  PENDING: 'Pendente',
  EXEMPT: 'Isento',
};

export function MonthlyCashPanel({ peladaId, peladaTitle, pixKey, syncVersion }: Props) {
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [data, setData] = useState<MonthlyCash | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getMonthlyCash(peladaId, month));
      setError(null);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Não foi possível carregar o caixa do mês.');
    } finally {
      setLoading(false);
    }
  }, [peladaId, month]);

  useEffect(() => {
    load();
  }, [load, syncVersion]);

  const months = data?.months || [];
  const idx = data ? months.findIndex((m) => m.key === data.month) : -1;
  const older = idx >= 0 && idx < months.length - 1 ? months[idx + 1] : null;
  const newer = idx > 0 ? months[idx - 1] : null;

  async function shareDebtors() {
    if (!data) return;
    const lines = data.debtors
      .filter((d) => d.amount > 0)
      .map((d) => {
        const monthly = d.items.some((i) => i.monthly);
        const games = d.items.filter((i) => !i.monthly && i.status !== 'WAITING_CONFIRMATION').length;
        const what = [monthly ? 'mensalidade' : null, games > 0 ? `${games} ${games === 1 ? 'jogo' : 'jogos'}` : null]
          .filter(Boolean)
          .join(' + ');
        return `• ${d.name}: ${formatBRL(d.amount)} (${what})`;
      });
    const message =
      `*${peladaTitle} — pendências de ${data.label.toLowerCase()}*\n\n` +
      lines.join('\n') +
      (pixKey ? `\n\nPix: ${pixKey}` : '') +
      `\n\nDepois de pagar, avisa no app que eu confirmo.`;
    await shareOrCopyText('Cobrança copiada', message, 'Lista de quem deve copiada para colar no WhatsApp.');
  }

  const owing = data?.debtors.filter((d) => d.amount > 0).length || 0;
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  async function addExpense() {
    const amount = parseCurrency(expAmount);
    if (expDesc.trim().length < 2 || !amount || amount <= 0) {
      showMessage('Despesa', 'Preencha a descrição e o valor.');
      return;
    }
    setSavingExp(true);
    try {
      await addPeladaExpense(peladaId, { description: expDesc.trim(), amount });
      setExpDesc('');
      setExpAmount('');
      await load();
    } catch (e: any) {
      showMessage('Despesa', e.response?.data?.error || 'Não foi possível salvar agora.');
    } finally {
      setSavingExp(false);
    }
  }

  function removeExpense(id: string, description: string) {
    showConfirm('Apagar despesa', `Apagar "${description}"?`, async () => {
      try {
        await deletePeladaExpense(peladaId, id);
        await load();
      } catch {
        showMessage('Despesa', 'Não foi possível apagar agora.');
      }
    }, 'Apagar');
  }

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Caixa do mês</Text>
        <View style={styles.monthNav}>
          <TouchableOpacity
            style={[styles.navBtn, !older && styles.navBtnOff]}
            disabled={!older || loading}
            onPress={() => older && setMonth(older.key)}
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
          >
            <Ionicons name="chevron-back" size={16} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.monthLabel} numberOfLines={1}>
            {data?.label || '...'}
          </Text>
          <TouchableOpacity
            style={[styles.navBtn, !newer && styles.navBtnOff]}
            disabled={!newer || loading}
            onPress={() => newer && setMonth(newer.key)}
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
          >
            <Ionicons name="chevron-forward" size={16} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {loading && !data ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
      ) : error ? (
        <Text style={styles.empty}>{error}</Text>
      ) : data ? (
        <View style={{ gap: spacing.md, opacity: loading ? 0.5 : 1 }}>
          <View>
            <View style={styles.totalsRow}>
              <View style={styles.totalBox}>
                <Text style={styles.totalLabel}>Recebido</Text>
                <Text style={[styles.totalValue, { color: colors.success }]}>{formatBRL(data.totals.received)}</Text>
              </View>
              <View style={styles.totalBox}>
                <Text style={styles.totalLabel}>Em análise</Text>
                <Text style={[styles.totalValue, { color: colors.info }]}>{formatBRL(data.totals.waiting)}</Text>
              </View>
              <View style={styles.totalBox}>
                <Text style={styles.totalLabel}>Pendente</Text>
                <Text style={[styles.totalValue, { color: data.totals.pending > 0 ? colors.error : colors.textPrimary }]}>
                  {formatBRL(data.totals.pending)}
                </Text>
              </View>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${data.totals.paidPct}%` }]} />
            </View>
            <Text style={styles.hint}>
              {data.totals.paidPct}% de {formatBRL(data.totals.expected)} · {data.editions.length}{' '}
              {data.editions.length === 1 ? 'pelada' : 'peladas'} no mês
            </Text>
          </View>

          {data.debtors.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.sectionTitle}>Quem deve</Text>
              {data.debtors.map((d) => {
                const monthly = d.items.some((i) => i.monthly);
                const games = d.items.filter((i) => !i.monthly);
                const detail = [
                  monthly ? 'Mensalidade' : null,
                  games.length > 0 ? games.map((g) => dayLabel(g.dateTime)).join(', ') : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <View key={d.key} style={styles.row}>
                    <Avatar name={d.name} photoUrl={d.photoUrl} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={1}>
                        {d.name}
                      </Text>
                      <Text style={styles.detail} numberOfLines={1}>
                        {detail}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {d.amount > 0 ? <Text style={[styles.amount, { color: colors.error }]}>{formatBRL(d.amount)}</Text> : null}
                      {d.waiting > 0 ? (
                        <Text style={[styles.detail, { color: colors.info }]}>{formatBRL(d.waiting)} em análise</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
              {owing > 0 ? (
                <TouchableOpacity style={styles.shareBtn} onPress={shareDebtors} accessibilityRole="button">
                  <Ionicons name="logo-whatsapp" size={16} color="#25D366" />
                  <Text style={styles.shareText}>Cobrar no WhatsApp ({owing})</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : data.totals.expected > 0 ? (
            <View style={styles.allPaid}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Text style={styles.allPaidText}>Ninguém devendo neste mês.</Text>
            </View>
          ) : null}

          {data.monthly.members.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.sectionTitle}>
                Mensalistas · {data.monthly.paidCount}/{data.monthly.members.length} pagos
              </Text>
              <View style={styles.chips}>
                {data.monthly.members.map((m) => (
                  <View
                    key={m.key}
                    style={[
                      styles.chip,
                      m.status === 'PAID' && { borderColor: colors.success },
                      m.status === 'WAITING_CONFIRMATION' && { borderColor: colors.info },
                    ]}
                  >
                    <Text style={styles.chipText} numberOfLines={1}>
                      {m.name.split(' ')[0]}
                    </Text>
                    <Text
                      style={[
                        styles.chipStatus,
                        { color: m.status === 'PAID' ? colors.success : m.status === 'WAITING_CONFIRMATION' ? colors.info : colors.error },
                      ]}
                    >
                      {STATUS_LABEL[m.status]}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {data.editions.length > 0 ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.sectionTitle}>Por pelada</Text>
              {data.editions.map((e) => (
                <View key={e.id} style={styles.editionRow}>
                  <Text style={styles.editionDate}>{dayLabel(e.dateTime)}</Text>
                  <Text style={styles.detail}>{e.players} jogadores</Text>
                  <View style={{ flex: 1 }} />
                  <Text style={[styles.detail, { color: colors.success }]}>{formatBRL(e.received)}</Text>
                  {e.open > 0 ? <Text style={[styles.detail, { color: colors.error }]}> · falta {formatBRL(e.open)}</Text> : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.empty}>Nenhuma pelada neste mês.</Text>
          )}
          <View style={{ gap: 6 }}>
            <Text style={styles.sectionTitle}>Despesas do mês</Text>
            {(data.expenses || []).length === 0 ? (
              <Text style={styles.detail}>Nenhuma despesa lançada (quadra, bola, coletes...).</Text>
            ) : (
              (data.expenses || []).map((e) => (
                <View key={e.id} style={styles.editionRow}>
                  <Text style={styles.editionDate}>{dayLabel(e.spentAt)}</Text>
                  <Text style={[styles.detail, { flex: 1 }]} numberOfLines={1}>
                    {e.description}
                  </Text>
                  <Text style={[styles.detail, { color: colors.error }]}>- {formatBRL(e.amount)}</Text>
                  <TouchableOpacity
                    onPress={() => removeExpense(e.id, e.description)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Apagar ${e.description}`}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))
            )}
            <View style={styles.expForm}>
              <TextInput
                value={expDesc}
                onChangeText={setExpDesc}
                placeholder="Ex.: aluguel da quadra"
                placeholderTextColor={colors.textMuted}
                style={[styles.expInput, { flex: 1 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                maxLength={80}
              />
              <TextInput
                value={expAmount}
                onChangeText={(t) => setExpAmount(maskCurrency(t))}
                placeholder="R$ 0,00"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                style={[styles.expInput, { width: 110 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
              />
              <TouchableOpacity
                style={[styles.expAdd, savingExp && { opacity: 0.5 }]}
                onPress={addExpense}
                disabled={savingExp}
                accessibilityRole="button"
                accessibilityLabel="Lançar despesa"
              >
                <Ionicons name="add" size={20} color={colors.textInverse} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.balanceBox}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.totalLabel}>Saldo do mês</Text>
              <Text style={styles.detail}>
                Recebido {formatBRL(data.totals.received)} − despesas {formatBRL(data.totals.expenses || 0)}
              </Text>
            </View>
            <Text
              style={[
                styles.balanceValue,
                { color: (data.totals.balance ?? data.totals.received) >= 0 ? colors.success : colors.error },
              ]}
              numberOfLines={1}
            >
              {(data.totals.balance ?? data.totals.received) < 0 ? '-' : ''}
              {formatBRL(Math.abs(data.totals.balance ?? data.totals.received))}
            </Text>
          </View>

          <Text style={styles.foot}>Mensalista conta uma vez no mês. Avulsos e goleiros contam por pelada.</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      marginBottom: spacing.md,
      gap: spacing.md,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
    title: { color: colors.textPrimary, fontSize: fonts.sizes.lg, fontWeight: '800' },
    monthNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    navBtn: {
      width: 34,
      height: 34,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navBtnOff: { opacity: 0.35 },
    monthLabel: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm, minWidth: 120, textAlign: 'center' },
    totalsRow: { flexDirection: 'row', gap: spacing.sm },
    totalBox: { flex: 1, backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.sm + 2, gap: 2 },
    totalLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
    totalValue: { fontFamily: fonts.display, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceLight, overflow: 'hidden', marginTop: spacing.sm },
    fill: { height: '100%', backgroundColor: colors.success, borderRadius: 3 },
    hint: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, marginTop: 6 },
    sectionTitle: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      paddingHorizontal: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
    },
    name: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm + 1 },
    detail: { color: colors.textMuted, fontSize: fonts.sizes.xs + 1 },
    amount: { fontFamily: fonts.display, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
    shareBtn: {
      minHeight: 44,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 4,
    },
    shareText: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm },
    allPaid: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    allPaidText: { color: colors.textSecondary, fontSize: fonts.sizes.sm },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: borderRadius.md,
      paddingHorizontal: 10,
      paddingVertical: 6,
      backgroundColor: colors.surface,
      maxWidth: 140,
    },
    chipText: { color: colors.textPrimary, fontWeight: '700', fontSize: fonts.sizes.sm },
    chipStatus: { fontSize: 11, fontWeight: '700' },
    editionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
    editionDate: { color: colors.textPrimary, fontWeight: '800', fontSize: fonts.sizes.sm, width: 44 },
    empty: { color: colors.textSecondary, fontSize: fonts.sizes.sm, textAlign: 'center', paddingVertical: spacing.sm },
    foot: { color: colors.textMuted, fontSize: 11 },
    expForm: { flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 4 },
    expInput: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: borderRadius.md,
      paddingHorizontal: 10,
      paddingVertical: 9,
      color: colors.textPrimary,
      fontSize: fonts.sizes.sm,
      minWidth: 0,
    },
    expAdd: {
      width: 40,
      height: 40,
      borderRadius: borderRadius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    balanceBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      padding: spacing.sm + 4,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    balanceValue: { fontFamily: fonts.display, fontSize: 22, flexShrink: 0, fontWeight: '800', fontVariant: ['tabular-nums'] },
  })
);
