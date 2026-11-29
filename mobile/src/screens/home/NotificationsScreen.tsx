// Notificacoes: avisos das peladas (lista aberta, jogo comecou, Pix, MVP...)
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { AppStackParamList } from '../../navigation';
import { colors, fonts, spacing, borderRadius, themed, alpha } from '../../constants/theme';
import { useResponsive } from '../../hooks/useResponsive';
import {
  AppNotification,
  NotificationType,
  listNotifications,
  markNotificationsRead,
} from '../../services/notificationService';
import { PushSettingsCard } from '../../components/PushSettingsCard';
import { NotificationPrefsCard } from '../../components/NotificationPrefsCard';

type Props = NativeStackScreenProps<AppStackParamList, 'Notifications'>;

const ICONS: Record<NotificationType, { name: any; tone: 'primary' | 'success' | 'warning' | 'gold' | 'error' }> = {
  NEW_EDITION: { name: 'list', tone: 'primary' },
  GAME_TODAY: { name: 'calendar', tone: 'primary' },
  SPOT_OPENED: { name: 'person-add', tone: 'warning' },
  PROMOTED_FROM_WAITLIST: { name: 'checkmark-circle', tone: 'success' },
  GAME_STARTED: { name: 'football', tone: 'error' },
  VOTING_OPEN: { name: 'star-half', tone: 'gold' },
  MVP_REVEALED: { name: 'trophy', tone: 'gold' },
  PAYMENT_CONFIRMED: { name: 'cash', tone: 'success' },
  PAYMENT_REPORTED: { name: 'cash-outline', tone: 'warning' },
  PAYMENT_PENDING: { name: 'alert-circle', tone: 'warning' },
  TEST: { name: 'notifications', tone: 'primary' },
};

export function timeAgo(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ontem';
  if (d < 7) return `${d} dias`;
  const date = new Date(iso);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function NotificationsScreen({ navigation }: Props) {
  const { containerMaxWidth, pagePadding, topSpace } = useResponsive();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listNotifications();
      setItems(data.items);
    } catch {
      // mantem a lista atual
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const unread = items.filter((n) => !n.readAt).length;

  async function markAll() {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    await markNotificationsRead().catch(() => undefined);
  }

  function open(n: AppNotification) {
    if (!n.readAt) {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: now } : x)));
      markNotificationsRead(n.id).catch(() => undefined);
    }
    if (!n.peladaId) return;
    if (n.type === 'GAME_STARTED') navigation.navigate('LivePelada', { peladaId: n.peladaId });
    else if (n.type === 'VOTING_OPEN' || n.type === 'MVP_REVEALED') navigation.navigate('PostGame', { peladaId: n.peladaId });
    else navigation.navigate('PeladaDetails', { peladaId: n.peladaId });
  }

  function renderItem({ item }: { item: AppNotification }) {
    const icon = ICONS[item.type] || ICONS.TEST;
    const tone = colors[icon.tone];
    const isUnread = !item.readAt;
    return (
      <TouchableOpacity
        style={[styles.item, isUnread && styles.itemUnread]}
        onPress={() => open(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.body}${isUnread ? '. Não lida' : ''}`}
      >
        <View style={[styles.itemIcon, { backgroundColor: alpha(tone, 0.14) }]}>
          <Ionicons name={icon.name} size={18} color={tone} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={styles.itemTop}>
            <Text style={[styles.itemTitle, isUnread && { fontWeight: '800' }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.itemTime}>{timeAgo(item.createdAt)}</Text>
          </View>
          <Text style={styles.itemBody} numberOfLines={3}>
            {item.body}
          </Text>
        </View>
        {isUnread && <View style={styles.dot} />}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBarWrapper}>
        <View style={[styles.topBar, { maxWidth: containerMaxWidth, paddingHorizontal: pagePadding, paddingTop: topSpace }]}>
          <TouchableOpacity
            onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('MainTabs'))}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
          >
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Notificações</Text>
          <View style={styles.topActions}>
            {unread > 0 ? (
              <TouchableOpacity onPress={markAll} style={styles.markAll} accessibilityRole="button">
                <Text style={styles.markAllText}>Marcar lidas</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => setShowPrefs((v) => !v)}
              style={[styles.gear, showPrefs && styles.gearActive]}
              accessibilityRole="button"
              accessibilityLabel="Escolher quais avisos receber"
              accessibilityState={{ expanded: showPrefs }}
            >
              <Ionicons name="options-outline" size={20} color={showPrefs ? colors.primary : colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.list,
            { maxWidth: containerMaxWidth, paddingHorizontal: pagePadding },
          ]}
          ListHeaderComponent={
            <View style={{ marginBottom: spacing.md, gap: spacing.md }}>
              {showPrefs ? (
                <>
                  <NotificationPrefsCard />
                  <PushSettingsCard />
                </>
              ) : (
                <PushSettingsCard hideWhenEnabled />
              )}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="notifications-off-outline" size={36} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>Nada por aqui ainda</Text>
              <Text style={styles.emptyBody}>
                Quando a lista abrir, o jogo começar ou o seu Pix for confirmado, o aviso aparece aqui.
              </Text>
            </View>
          }
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.primary}
            />
          }
        />
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    topBarWrapper: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
    topBar: {
      width: '100%',
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    backBtn: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
    topTitle: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800', textAlign: 'center' },
    markAll: { minHeight: 44, justifyContent: 'center' },
    topActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    gear: { width: 40, height: 40, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
    gearActive: { backgroundColor: colors.primarySoft },
    markAllText: { color: colors.primary, fontWeight: '700', fontSize: fonts.sizes.sm },
    list: { width: '100%', alignSelf: 'center', paddingTop: spacing.md, paddingBottom: spacing.xxl },
    item: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm + 4,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    itemUnread: { borderColor: colors.borderStrong, backgroundColor: colors.surfaceElevated },
    itemIcon: { width: 36, height: 36, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
    itemTop: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
    itemTitle: { flex: 1, color: colors.textPrimary, fontSize: fonts.sizes.md - 1, fontWeight: '700' },
    itemTime: { color: colors.textMuted, fontSize: fonts.sizes.xs },
    itemBody: { color: colors.textSecondary, fontSize: fonts.sizes.sm, lineHeight: 19 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
    empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
    emptyTitle: { color: colors.textPrimary, fontSize: fonts.sizes.md, fontWeight: '800' },
    emptyBody: { color: colors.textSecondary, fontSize: fonts.sizes.sm, textAlign: 'center', lineHeight: 19 },
  })
);
