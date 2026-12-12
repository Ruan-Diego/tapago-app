import {
  HISTORY_WINDOW_DAYS,
  addDays,
  type Activity,
  type Daily,
  type InventoryItem,
  type ShopItem,
} from '@tapago/core';
import {
  activitiesRepository,
  dailyRepository,
  inventoryRepository,
  missionsRepository,
  shopRepository,
  tasksRepository,
  timerRepository,
  type MissionsSnapshot,
  type TasksSnapshot,
  type TimerSnapshot,
} from '@tapago/data';
import { useEffect } from 'react';
import { create } from 'zustand';

import { reportError } from '@/platform/crashReports';

import { clearUndo } from './undo';

interface LedgerState {
  /** `null` enquanto carrega. */
  activities: Activity[] | null;
  shopItems: ShopItem[] | null;
  inventory: InventoryItem[] | null;
  timer: TimerSnapshot | null;
  /** As tarefas do dia em aberto, inclusive as atrasadas. */
  tasks: TasksSnapshot | null;
  /** Agregados do maior período do Histórico e do anterior a ele. */
  dailies: Daily[] | null;
  /** Todos os agregados, lidos uma vez quando o Histórico ou o Perfil abre. */
  allDailies: Daily[] | null;
  /** As missões de ontem e de hoje; `since` é o dia a partir do qual foram lidas. */
  missions: (MissionsSnapshot & { since: string }) | null;
  error: boolean;
}

const EMPTY: LedgerState = {
  activities: null,
  shopItems: null,
  inventory: null,
  timer: null,
  tasks: null,
  dailies: null,
  allDailies: null,
  missions: null,
  error: false,
};

export const useLedger = create<LedgerState>(() => EMPTY);

function fail(error: Error) {
  reportError('Falha ao ler os dados.', error);
  useLedger.setState({ error: true });
}

/** A conta dos listeners ligados: uma resposta atrasada de outra conta é descartada. */
let currentUid: string | null = null;
let loadingAllFor: string | null = null;

/** Lê uma vez por sessão os agregados antigos. Se falhar, a próxima abertura tenta de novo. */
export function loadAllDailies(uid: string) {
  if (loadingAllFor === uid || useLedger.getState().allDailies !== null) return;
  loadingAllFor = uid;
  dailyRepository
    .getAll(uid)
    .then((allDailies) => {
      if (currentUid === uid) useLedger.setState({ allDailies });
    })
    .catch((error: unknown) => console.warn('Falha ao ler todo o histórico.', error))
    .finally(() => {
      if (loadingAllFor === uid) loadingAllFor = null;
    });
}

/**
 * Listeners compartilhados pelas abas, um por coleção e por conta, para não gastar leituras da
 * cota do Spark. Os agregados e as missões são religados só quando o dia vira.
 */
export function useLedgerSubscription(uid: string | undefined, today: string) {
  useEffect(() => {
    if (!uid) return;
    currentUid = uid;
    const stopActivities = activitiesRepository.watch(
      uid,
      (activities) => useLedger.setState({ activities }),
      fail,
    );
    const stopShop = shopRepository.watch(
      uid,
      (shopItems) => useLedger.setState({ shopItems }),
      fail,
    );
    const stopInventory = inventoryRepository.watch(
      uid,
      (inventory) => useLedger.setState({ inventory }),
      fail,
    );
    const stopTimer = timerRepository.watch(uid, (timer) => useLedger.setState({ timer }), fail);
    const stopTasks = tasksRepository.watchOpen(
      uid,
      (tasks) => useLedger.setState({ tasks }),
      // Sem as tarefas o resto do app continua valendo: não vira erro na tela.
      (error) => console.warn('Falha ao ler as tarefas do dia.', error),
    );
    return () => {
      stopActivities();
      stopShop();
      stopInventory();
      stopTimer();
      stopTasks();
      currentUid = null;
      clearUndo();
      useLedger.setState(EMPTY);
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    return dailyRepository.watchSince(
      uid,
      addDays(today, 1 - HISTORY_WINDOW_DAYS),
      (dailies) => useLedger.setState({ dailies }),
      fail,
    );
  }, [uid, today]);

  useEffect(() => {
    if (!uid) return;
    // A de ontem entra para o sorteio não repetir o par (R17).
    const since = addDays(today, -1);
    return missionsRepository.watchSince(
      uid,
      since,
      (snapshot) => useLedger.setState({ missions: { ...snapshot, since } }),
      // Sem as missões o resto do app continua valendo: não vira erro na tela.
      (error) => console.warn('Falha ao ler a missão do dia.', error),
    );
  }, [uid, today]);
}
