import { habitReminders, type HabitReminder } from '@tapago/core';
import { useEffect, useMemo } from 'react';

import { useLedger } from '@/ledger/store';
import { deviceTimeZone, useDayStartHour, useToday } from '@/ledger/useToday';
import { REMINDERS_HERE, syncHabitReminders } from '@/platform/reminders';
import { useSession } from '@/session/store';

const NONE: HabitReminder[] = [];

/**
 * Ligado uma vez, no layout das abas: mantém agendados neste aparelho os lembretes dos hábitos
 * (HAB-04). Refaz quando um hábito muda, é arquivado ou é feito, e na virada do dia.
 */
export function useHabitReminders() {
  const timeZone = useSession((state) => state.profile?.timezone) ?? deviceTimeZone();
  const dayStartHour = useDayStartHour();
  const today = useToday();
  const activities = useLedger((state) => state.activities);
  const dailies = useLedger((state) => state.dailies);
  const ready =
    useSession((state) => state.profile !== null) && activities !== null && dailies !== null;

  const reminders = useMemo(() => {
    if (!REMINDERS_HERE || !activities || !dailies) return NONE;
    const counts = dailies.find((daily) => daily.date === today)?.counts ?? {};
    return habitReminders({ activities, counts, now: new Date(), timeZone, dayStartHour });
  }, [activities, dailies, today, timeZone, dayStartHour]);

  // Todo registro muda os agregados; só se agenda de novo quando o resultado muda.
  const plan = JSON.stringify(reminders);
  useEffect(() => {
    if (ready) void syncHabitReminders(reminders);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `plan` é o conteúdo de `reminders`.
  }, [ready, plan]);
}
