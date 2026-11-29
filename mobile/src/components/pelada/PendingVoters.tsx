// Quem ainda nao votou (so o nome, o voto continua secreto) e aviso "voce ainda nao votou"
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../ui/Avatar';
import { colors, fonts, spacing, borderRadius, themed } from '../../constants/theme';

interface Person {
  id: string;
  name: string;
  photoUrl: string | null;
}

const PREVIEW = 8;

/** "Pedro Marra Turra" -> "Pedro T." (diferencia nomes iguais) */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function PendingVoters({ people, label = 'Faltam votar' }: { people: Person[]; label?: string }) {
  const [expanded, setExpanded] = useState(false);
  if (people.length === 0) {
    return (
      <View style={styles.allDone}>
        <Ionicons name="checkmark-circle" size={15} color={colors.success} />
        <Text style={styles.allDoneText}>Todo mundo já votou.</Text>
      </View>
    );
  }
  const shown = expanded ? people : people.slice(0, PREVIEW);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>
        {label} ({people.length})
      </Text>
      <View style={styles.chips}>
        {shown.map((p) => (
          <View key={p.id} style={styles.chip}>
            <Avatar name={p.name} photoUrl={p.photoUrl} size={20} />
            <Text style={styles.chipText} numberOfLines={1}>
              {shortName(p.name)}
            </Text>
          </View>
        ))}
        {people.length > PREVIEW ? (
          <Pressable onPress={() => setExpanded((v) => !v)} style={styles.more} accessibilityRole="button">
            <Text style={styles.moreText}>{expanded ? 'ver menos' : `+${people.length - PREVIEW}`}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function NotVotedBadge({ text = 'Você ainda não votou' }: { text?: string }) {
  return (
    <View style={styles.badge} accessibilityLabel={text}>
      <Ionicons name="alert-circle" size={13} color={colors.warning} />
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    label: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1, fontWeight: '700' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingLeft: 3,
      paddingRight: 9,
      paddingVertical: 3,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: 130,
    },
    chipText: { color: colors.textPrimary, fontSize: 12, fontWeight: '600' },
    more: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      justifyContent: 'center',
    },
    moreText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
    allDone: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    allDoneText: { color: colors.textSecondary, fontSize: fonts.sizes.xs + 1 },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      alignSelf: 'flex-start',
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: borderRadius.full,
      backgroundColor: colors.warningSoft,
    },
    badgeText: { color: colors.warning, fontSize: 12, fontWeight: '800' },
  })
);
