import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { api } from './api';
import { backendConfigured, currentUserId } from './client';

/**
 * Whether any space on this device has something the partner added since it
 * was last opened. Only asks the server when this device already has an account.
 */
export function useHasUnread(): boolean {
  const [unread, setUnread] = useState(false);

  const check = useCallback(async () => {
    if (!backendConfigured || !(await currentUserId())) return;
    const total = await api.unreadTotal().catch(() => 0);
    setUnread(total > 0);
  }, []);

  useFocusEffect(
    useCallback(() => {
      check();
    }, [check]),
  );

  useEffect(() => {
    if (!backendConfigured) return;
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    const channel = api
      .realtime()
      .channel('unread')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events' }, () => check())
      .subscribe();
    return () => {
      sub.remove();
      api.realtime().removeChannel(channel);
    };
  }, [check]);

  return unread;
}
