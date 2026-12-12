import { dayKey } from '@tapago/core';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/session/store';

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** A hora em que o dia do usuário começa (R19). */
export function useDayStartHour(): number {
  return useSession((state) => state.profile?.dayStartHour) ?? 0;
}

/** O dia de hoje no fuso do usuário; vira na hora escolhida mesmo com o app aberto. */
export function useToday(): string {
  const timeZone = useSession((state) => state.profile?.timezone) ?? deviceTimeZone();
  const dayStartHour = useDayStartHour();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 30_000);
    // Em segundo plano os timers param: confere de novo na volta.
    const subscription = AppState.addEventListener('change', refresh);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  return dayKey(now, timeZone, dayStartHour);
}
