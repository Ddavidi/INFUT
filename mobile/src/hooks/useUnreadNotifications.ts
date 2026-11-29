// Contador do sino: atualiza ao focar a tela, ao voltar para a aba e a cada minuto
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getUnreadCount } from '../services/notificationService';

const POLL_MS = 60_000;

export function useUnreadNotifications(): number {
  const [count, setCount] = useState(0);
  const focused = useRef(false);

  const refresh = useCallback(async () => {
    try {
      setCount(await getUnreadCount());
    } catch {
      // mantem o valor atual
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      refresh();
      const timer = setInterval(() => {
        if (focused.current) refresh();
      }, POLL_MS);
      return () => {
        focused.current = false;
        clearInterval(timer);
      };
    }, [refresh])
  );

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible' && focused.current) refresh();
      };
      document.addEventListener('visibilitychange', onVisible);
      return () => document.removeEventListener('visibilitychange', onVisible);
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && focused.current) refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return count;
}
