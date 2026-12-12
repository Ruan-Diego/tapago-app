import { unchargedDays } from '@tapago/core';
import { useEffect } from 'react';

import { chargeOverdueTasks } from '@/ledger/actions';
import { useLedger } from '@/ledger/store';
import { useToday } from '@/ledger/useToday';
import { useSession } from '@/session/store';

/** Quanto esperar o servidor dizer que a tarefa já foi feita ou descontada em outro aparelho. */
const CACHE_GRACE_MS = 5000;

/**
 * Ligado uma vez, no layout das abas: ao abrir o app ou na virada do dia, desconta as tarefas que
 * não foram feitas (R21). Sem servidor próprio, o desconto sai quando algum aparelho abre o app, e
 * conta no dia que passou.
 */
export function useTaskController() {
  const ready = useSession((state) => state.profile !== null);
  const today = useToday();
  const snapshot = useLedger((state) => state.tasks);

  useEffect(() => {
    if (!ready || !snapshot) return;
    const overdue = snapshot.tasks.filter((task) => unchargedDays(task, today).length > 0);
    if (overdue.length === 0) return;
    const delay = snapshot.fromCache ? CACHE_GRACE_MS : 0;
    const handle = setTimeout(() => chargeOverdueTasks(overdue), delay);
    return () => clearTimeout(handle);
  }, [ready, today, snapshot]);
}
