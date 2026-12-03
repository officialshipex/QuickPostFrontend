import { useState, useCallback, useRef } from 'react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastState {
  type: ToastType;
  text: string;
}

export function useToast(duration = 3000) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((type: ToastType, text: string) => {
    setToast({ type, text });
    // A long error (e.g. why a courier refused a cancel) stays long enough to read: ~60 ms a character, up to 10 s.
    const ms = type === 'error' ? Math.min(10000, Math.max(duration, String(text || '').length * 60)) : duration;
    // a newer toast must not be closed by the previous one's timer
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), ms);
  }, [duration]);

  const closeToast = useCallback(() => setToast(null), []);

  return { toast, showToast, closeToast };
}
