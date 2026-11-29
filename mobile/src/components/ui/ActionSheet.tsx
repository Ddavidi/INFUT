// Menu de acoes que sobe de baixo (ex.: "Gerenciar" da pelada)
import React from 'react';
import { Modal, View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export interface ActionSheetItem {
  key: string;
  label: string;
  description?: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  destructive?: boolean;
  onPress: () => void;
}

interface Props {
  visible: boolean;
  title: string;
  items: ActionSheetItem[];
  onClose: () => void;
}

export function ActionSheet({ visible, title, items, onClose }: Props) {
  useEscapeKey(visible, onClose);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Fechar menu">
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.handle} />
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {items.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => {
                onClose();
                item.onPress();
              }}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityHint={item.description}
            >
              <View style={[styles.iconWrap, item.destructive && styles.iconWrapDanger]}>
                <Ionicons
                  name={item.icon}
                  size={19}
                  color={item.destructive ? colors.error : colors.textPrimary}
                />
              </View>
              <View style={styles.itemText}>
                <Text style={[styles.itemLabel, item.destructive && { color: colors.error }]}>
                  {item.label}
                </Text>
                {item.description ? <Text style={styles.itemDescription}>{item.description}</Text> : null}
              </View>
              {!item.destructive && <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />}
            </Pressable>
          ))}
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.cancel, pressed && styles.itemPressed]}
            accessibilityRole="button"
          >
            <Text style={styles.cancelText}>Fechar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    sheet: {
      width: '100%',
      maxWidth: 560,
      backgroundColor: colors.card,
      borderTopLeftRadius: borderRadius.xl,
      borderTopRightRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.lg,
      paddingTop: spacing.sm,
      gap: 2,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderStrong,
      marginBottom: spacing.sm,
    },
    title: {
      color: colors.textPrimary,
      fontSize: fonts.sizes.lg,
      fontWeight: '800',
      paddingHorizontal: spacing.xs,
      paddingBottom: spacing.sm,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md - 4,
      minHeight: 56,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.md,
    },
    itemPressed: {
      backgroundColor: colors.surfaceLight,
    },
    iconWrap: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapDanger: {
      backgroundColor: colors.errorSoft,
    },
    itemText: {
      flex: 1,
      gap: 2,
    },
    itemLabel: {
      color: colors.textPrimary,
      fontSize: fonts.sizes.md,
      fontWeight: '600',
    },
    itemDescription: {
      color: colors.textSecondary,
      fontSize: fonts.sizes.xs + 1,
    },
    cancel: {
      marginTop: spacing.sm,
      minHeight: 48,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceLight,
    },
    cancelText: {
      color: colors.textPrimary,
      fontSize: fonts.sizes.md,
      fontWeight: '700',
    },
  })
);
