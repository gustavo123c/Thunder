import { useCallback, useEffect, useState } from 'react';

/**
 * A countdown in whole seconds ("Reenviar código em 42 s"). `start()` begins it; `remaining`
 * is 0 when the action is allowed again. Clock reads happen only in handlers and timers.
 */
export function useCooldown(seconds: number) {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (until === 0) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [until]);

  const start = useCallback(() => {
    const current = Date.now();
    setNow(current);
    setUntil(current + seconds * 1000);
  }, [seconds]);

  const remaining = until > now ? Math.ceil((until - now) / 1000) : 0;
  return { remaining, start };
}
