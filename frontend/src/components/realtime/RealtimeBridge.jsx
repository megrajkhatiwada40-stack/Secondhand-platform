import { useEffect } from 'react';
import { connectRealtime, disconnectRealtime, subscribeRealtime } from '../../lib/realtime';
import { useAuthStore } from '../../store/authStore';
import { useNotificationStore } from '../../store/notificationStore';

/**
 * Keeps one authenticated Socket.IO connection alive for the signed-in user
 * and routes realtime notifications into the notification store.
 */
export default function RealtimeBridge() {
  const userId = useAuthStore((state) => state.user?.id);
  const receive = useNotificationStore((state) => state.receive);
  const reset = useNotificationStore((state) => state.reset);

  useEffect(() => {
    if (!userId) {
      disconnectRealtime();
      return undefined;
    }
    connectRealtime(userId);
    return () => disconnectRealtime();
  }, [userId]);

  useEffect(() => {
    reset();
  }, [userId, reset]);

  useEffect(() => {
    if (!userId) return undefined;
    return subscribeRealtime('notification:new', (notification) => {
      receive(notification);
    });
  }, [userId, receive]);

  return null;
}
