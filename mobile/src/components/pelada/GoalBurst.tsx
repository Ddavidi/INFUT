// Comemoracao de gol no placar: "GOL!" na cor do time, entra e some sozinho
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View, AccessibilityInfo } from 'react-native';
import { fonts } from '../../constants/theme';
import { textOnColor } from '../../utils/teamColors';

export interface GoalBurstEvent {
  key: string;
  teamName: string;
  scorerName: string | null;
  ownGoal: boolean;
  color: string;
}

export function GoalBurst({ event, onDone }: { event: GoalBurstEvent | null; onDone: () => void }) {
  const scale = useRef(new Animated.Value(0.6)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!event) return;
    AccessibilityInfo.announceForAccessibility?.(
      `Gol do ${event.teamName}${event.scorerName ? `, ${event.scorerName}` : ''}`
    );
    scale.setValue(0.6);
    opacity.setValue(0);
    Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
      ]),
      Animated.delay(1100),
      Animated.timing(opacity, { toValue: 0, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
    // some por tempo, mesmo se o navegador pausar a animacao (aba em segundo plano)
    const timer = setTimeout(onDone, 1700);
    return () => clearTimeout(timer);
  }, [event?.key]);

  if (!event) return null;
  const fg = textOnColor(event.color);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.layer]}>
      <Animated.View
        style={[
          styles.overlay,
          { backgroundColor: event.color, opacity },
        ]}
      >
        <Animated.Text style={[styles.goal, { color: fg, transform: [{ scale }] }]}>
          {event.ownGoal ? 'GOL CONTRA' : 'GOOOL!'}
        </Animated.Text>
        <Text style={[styles.who, { color: fg }]} numberOfLines={1}>
          {event.scorerName ? `${event.scorerName} · ` : ''}
          {event.teamName}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { zIndex: 20, elevation: 20 },
  overlay: {
    flex: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  goal: {
    fontFamily: fonts.display,
    fontSize: 56,
    fontWeight: '800',
    letterSpacing: 1,
  },
  who: { fontSize: 15, fontWeight: '700', opacity: 0.9 },
});
