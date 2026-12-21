import { useEffect, useRef } from 'react';
import { subscribeRealtime } from './realtime';

export function useRealtimeEvent(event, handler) {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!event) return undefined;
    return subscribeRealtime(event, (payload) => handlerRef.current?.(payload));
  }, [event]);
}

export default useRealtimeEvent;
