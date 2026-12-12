import {
  MISSION_BONUS,
  dayKey,
  earnsHabitBonus,
  entryDay,
  formatDuration,
  formatMoney,
  habitBonusId,
  isExpired,
  isMissionComplete,
  isTaskLate,
  moveInOrder,
  nextCharge,
  unchargedDays,
  undoPlan,
  usedMinutes,
  type Activity,
  type Entry,
  type InventoryItem,
  type Mission,
  type Registration,
  type Session,
  type ShopItem,
  type Task,
  type UndoPlan,
  type UndoState,
} from '@tapago/core';
import {
  activitiesRepository,
  missionsRepository,
  shopRepository,
  tasksRepository,
  timerRepository,
  type ActionContext,
} from '@tapago/data';

import { confirm } from '@/platform/confirm';
import { reportError } from '@/platform/crashReports';
import { deviceId } from '@/platform/deviceId';
import { requestAlertPermission } from '@/platform/notifications';
import { useSession } from '@/session/store';
import { buildReceipt, type Receipt } from '@/shop/receipt';

import { useLedger } from './store';
import { showToast } from './toast';
import { offerUndo } from './undo';

/** Um toque duplo em "Começar" não pode disparar duas escritas antes de a tela atualizar. */
const START_COOLDOWN_MS = 1000;
let lastStart = 0;

export function actionContext(): ActionContext | null {
  const { user, profile } = useSession.getState();
  if (!user || !profile) return null;
  return {
    uid: user.uid,
    at: new Date(),
    deviceId: deviceId(),
    timeZone: profile.timezone,
    dayStartHour: profile.dayStartHour,
  };
}

/** O dia em que a ação conta (R19). */
export const actionDay = ({ at, timeZone, dayStartHour }: ActionContext) =>
  dayKey(at, timeZone, dayStartHour);

/**
 * A tela não espera a escrita: o cache local atualiza na hora, também sem internet. Só uma
 * recusa do servidor aparece depois, e o Firestore desfaz a mudança sozinho.
 */
export function save(write: Promise<void>) {
  write.catch((error: unknown) => {
    reportError('Falha ao salvar.', error);
    showToast('Não foi possível salvar. A mudança foi desfeita.');
  });
}

/** A recusa das regras: outro aparelho chegou antes. */
const isDenied = (error: unknown) =>
  String((error as { code?: unknown }).code).endsWith('permission-denied');

/** Bônus já pedidos com o app aberto, antes de o agregado do dia mostrar o pagamento. */
const requestedBonuses = new Set<string>();

/**
 * O pagamento do bônus do hábito, se este registro dá direito a ele (R13), ou `null`.
 * Precisa ser chamado antes de gravar o registro, com o agregado ainda sem ele.
 */
function habitBonusFor(context: ActionContext, activity: Activity): (() => Entry) | null {
  const { habit } = activity;
  const { dailies } = useLedger.getState();
  if (!habit || !dailies) return null;
  const today = actionDay(context);
  const daily = dailies.find((candidate) => candidate.date === today);
  const reversals = daily?.undone[activity.id] ?? 0;
  const id = habitBonusId(activity.id, today, reversals);
  const paid = (daily?.bonuses[activity.id] ?? 0) > 0 || requestedBonuses.has(id);
  if (!earnsHabitBonus(activity, (daily?.counts[activity.id] ?? 0) + 1, paid)) return null;

  return () => {
    requestedBonuses.add(id);
    const { entry, write } = activitiesRepository.payHabitBonus(
      context,
      { ...activity, habit },
      reversals,
    );
    write.catch((error: unknown) => {
      // Outro aparelho pode ter pagado antes: a recusa do servidor é esperada.
      if (isDenied(error)) {
        console.warn('O bônus do dia já tinha sido pago.', error);
        return;
      }
      requestedBonuses.delete(id);
      reportError('Falha ao pagar o bônus.', error);
      showToast('Não foi possível salvar o bônus. Ele volta no próximo registro.');
    });
    return entry;
  };
}

/**
 * Escritas da missão já pedidas com o app aberto. Cada uma é tentada uma vez: se o servidor
 * recusar, o cache local volta atrás, e insistir repetiria a recusa sem parar.
 */
const requestedMissions = new Set<string>();

const missionKey = (uid: string, date: string, activities: Mission['activities']) =>
  `${uid}:${date}:${activities.map(({ id }) => id).join(',')}`;

/** Um pagamento por vez que a missão é cumprida: depois de um estorno, vale pedir de novo. */
const paymentKey = (uid: string, { date, activities, reversals }: Mission) =>
  `pagar:${missionKey(uid, date, activities)}:${reversals ?? 0}`;

function onMissionRefused(error: unknown) {
  if (isDenied(error)) console.warn('A missão do dia já tinha mudado em outro aparelho.', error);
  else reportError('Falha ao salvar a missão do dia.', error);
}

/** Gravar a missão sorteada. Vale a primeira gravada no dia, de qualquer aparelho. */
export function createMission(uid: string, date: string, activities: Mission['activities']) {
  const key = `criar:${uid}:${date}`;
  if (requestedMissions.has(key)) return;
  requestedMissions.add(key);
  missionsRepository.create(uid, date, activities).catch(onMissionRefused);
}

export function replaceMission(uid: string, mission: Mission, activities: Mission['activities']) {
  const key = `trocar:${missionKey(uid, mission.date, activities)}`;
  if (requestedMissions.has(key)) return;
  requestedMissions.add(key);
  missionsRepository.replace(uid, mission.date, activities).catch(onMissionRefused);
}

/** Pede o pagamento do bônus (R18). `null` se ele já tinha sido pedido. */
function payMission(context: ActionContext, mission: Mission): Entry | null {
  const key = paymentKey(context.uid, mission);
  if (requestedMissions.has(key)) return null;
  requestedMissions.add(key);
  const { entry, write } = missionsRepository.payBonus(context, mission);
  write.catch((error: unknown) => {
    onMissionRefused(error);
    if (isDenied(error)) return;
    requestedMissions.delete(key);
    showToast('Não foi possível salvar o bônus da missão.');
  });
  return entry;
}

/** A missão cumprida sem um toque agora: registros de antes do sorteio ou de outro aparelho. */
export function payPendingMission(mission: Mission) {
  const context = actionContext();
  // Missão de um dia que já virou expira (R18).
  if (!context || actionDay(context) !== mission.date) return;
  if (!payMission(context, mission)) return;
  const names = mission.activities.map(({ name }) => name).join(' + ');
  showToast(`Missão cumprida! ${names}.`, `+${formatMoney(MISSION_BONUS)}`);
}

/**
 * A missão que este registro cumpre, ou `null`. Como no hábito, precisa ser chamada antes de
 * gravar o registro, com o agregado ainda sem ele.
 */
function missionCompletedBy(context: ActionContext, activity: Activity): Mission | null {
  const { missions, dailies } = useLedger.getState();
  if (!missions || !dailies) return null;
  const today = actionDay(context);
  const mission = missions.missions.find((candidate) => candidate.date === today);
  if (!mission || mission.completedAt) return null;
  if (!mission.activities.some(({ id }) => id === activity.id)) return null;
  const counts = { ...dailies.find((daily) => daily.date === today)?.counts };
  counts[activity.id] = (counts[activity.id] ?? 0) + 1;
  return isMissionComplete(mission, counts) ? mission : null;
}

/** Registrar com 1 toque, sem confirmação (ACT-03). O erro se corrige com o desfazer (ACT-05). */
export function registerActivity(tapped: Activity) {
  const context = actionContext();
  if (!context) return;
  // A versão mais nova: um segundo toque pode chegar antes de o cartão ser redesenhado.
  const activity =
    useLedger.getState().activities?.find((candidate) => candidate.id === tapped.id) ?? tapped;
  const { value } = nextCharge(activity, actionDay(context));
  const payHabit = habitBonusFor(context, activity);
  const mission = missionCompletedBy(context, activity);
  const { entry, write } = activitiesRepository.register(context, activity);
  save(write);
  // Cada bônus em um lote separado, depois do registro: se for recusado, o registro fica.
  const habitEntry = payHabit?.() ?? null;
  const missionEntry = mission && payMission(context, mission);
  const bonuses = [habitEntry, missionEntry].filter((bonus) => bonus !== null);

  const positive = activity.kind === 'positive';
  const bonus = bonuses.reduce((sum, paid) => sum + paid.value, 0);
  let text = `${activity.name} — ${positive ? 'feito.' : 'registrado.'}`;
  let amount = `${positive ? '+' : '−'}${formatMoney(value)}`;
  if (bonus > 0) {
    const title = !missionEntry
      ? 'Hábito completo!'
      : habitEntry
        ? 'Hábito e missão do dia completos!'
        : 'Missão cumprida!';
    text = `${title} ${activity.name}: ${formatMoney(value)} + ${formatMoney(bonus)} de bônus.`;
    amount = `+${formatMoney(value + bonus)}`;
  }
  offerUndo({
    id: entry.id,
    revert: () => undoRegistration({ entry, bonuses }),
    text,
    amount,
    name: activity.name,
  });
}

/** O que os listeners sabem do dia do registro: basta para desfazer o que acabou de acontecer. */
function liveUndoState({ entry }: Registration, context: ActionContext): UndoState | null {
  const { activities, dailies, missions } = useLedger.getState();
  const activity = activities?.find((candidate) => candidate.id === entry.refId);
  if (!activity) return null;
  const date = entryDay(entry, context.timeZone);
  return {
    activity,
    daily: dailies?.find((daily) => daily.date === date),
    mission: missions?.missions.find((mission) => mission.date === date),
    timeZone: context.timeZone,
  };
}

/** Desfazer pelo aviso, logo depois do registro (ACT-05). */
function undoRegistration(registration: Registration) {
  const context = actionContext();
  const state = context && liveUndoState(registration, context);
  if (context && state) revertRegistration(context, registration, undoPlan(registration, state));
}

/**
 * Desfazer um registro (R8): estorna o lançamento e os bônus que deixaram de valer, e volta a
 * sequência ou a escalada. Nada é apagado.
 */
export function revertRegistration(
  context: ActionContext,
  { entry }: Registration,
  plan: UndoPlan,
) {
  save(activitiesRepository.undo(context, entry, plan));
  for (const bonus of plan.bonuses) {
    // Se outro aparelho já tinha estornado (ou o pagamento foi recusado), não há o que avisar.
    activitiesRepository.undoBonus(context, bonus).catch((error: unknown) => {
      console.warn('O bônus não precisou ser estornado.', error);
    });
  }
  showToast(
    plan.bonuses.length > 0
      ? `${entry.name} — desfeito, com o bônus.`
      : `${entry.name} — desfeito.`,
  );
}

/**
 * Escritas das tarefas já pedidas com o app aberto, para não repetir as recusadas (outro aparelho
 * chegou antes) nem aceitar um toque duplo.
 */
const requestedTasks = new Set<string>();

const closingKey = (id: string) => `fechar:${id}`;

/** Descontar os dias que passaram sem a tarefa feita. Devolve quantos foram pedidos agora. */
function chargeMissedDays(context: ActionContext, task: Task): number {
  const missed = unchargedDays(task, actionDay(context)).filter((day) => {
    const key = `descontar:${context.uid}:${task.id}:${day}`;
    if (requestedTasks.has(key)) return false;
    requestedTasks.add(key);
    return true;
  });
  for (const day of missed) {
    tasksRepository.charge(context, task, day).catch((error: unknown) => {
      if (isDenied(error)) {
        console.warn('A tarefa já tinha mudado em outro aparelho.', error);
        return;
      }
      requestedTasks.delete(`descontar:${context.uid}:${task.id}:${day}`);
      reportError('Falha ao descontar a tarefa.', error);
    });
  }
  return missed.length;
}

/** Na virada do dia ou ao abrir o app: o desconto de cada dia que passou (R21). */
export function chargeOverdueTasks(tasks: readonly Task[]) {
  const context = actionContext();
  if (!context) return;
  const charged = tasks
    .map((task) => ({ task, days: chargeMissedDays(context, task) }))
    .filter(({ days }) => days > 0);
  const [first] = charged;
  if (!first) return;
  const total = charged.reduce((sum, { task, days }) => sum + task.value * days, 0);
  const times = charged.reduce((sum, { days }) => sum + days, 0);
  const detail = times === 1 ? 'não foi feita no dia.' : `${first.days} dias sem fazer.`;
  showToast(
    charged.length === 1
      ? `${first.task.name} — ${detail}`
      : `${charged.length} tarefas do dia não foram feitas.`,
    `−${formatMoney(total)}`,
  );
}

/** Concluir uma tarefa: no dia, paga; com atraso, só para de descontar (R21). */
export function completeTask(task: Task) {
  const context = actionContext();
  if (!context || requestedTasks.has(closingKey(task.id))) return;
  requestedTasks.add(closingKey(task.id));
  const release = () => requestedTasks.delete(closingKey(task.id));

  if (isTaskLate(task, actionDay(context)) || task.chargedThrough) {
    closeTask(context, task, 'late').catch(release);
    showToast(`${task.name} — feita com atraso. Não desconta mais.`);
    return;
  }
  const { entry, write } = tasksRepository.complete(context, task);
  write.catch(release);
  save(write);
  offerUndo({
    id: entry.id,
    revert: () => undoTask(entry),
    text: `${task.name} — feito.`,
    amount: `+${formatMoney(task.value)}`,
    name: task.name,
  });
}

/** Fechar sem pagar. O que passou até aqui ainda é descontado. */
function closeTask(context: ActionContext, task: Task, status: 'late' | 'dropped'): Promise<void> {
  chargeMissedDays(context, task);
  const write = tasksRepository.close(context.uid, task.id, status);
  save(write);
  return write;
}

/** Excluir a tarefa, com confirmação: some da lista e para de descontar. */
export async function dropTask(task: Task): Promise<boolean> {
  const asked = actionContext();
  if (!asked) return false;
  const late = isTaskLate(task, actionDay(asked));
  const proceed = await confirm({
    title: `Excluir "${task.name}"?`,
    message: late
      ? 'Ela para de descontar. O que já foi descontado continua no Histórico, onde dá para desfazer.'
      : 'Ela sai da lista de hoje, sem ganhar nem perder nada.',
    confirmLabel: 'Excluir',
  });
  const context = actionContext();
  if (!proceed || !context || requestedTasks.has(closingKey(task.id))) return false;
  requestedTasks.add(closingKey(task.id));
  closeTask(context, task, 'dropped').catch(() => requestedTasks.delete(closingKey(task.id)));
  showToast(`${task.name} — excluída.`);
  return true;
}

/** Desfazer uma tarefa feita: no mesmo dia, ela volta para a lista. */
export function undoTask(entry: Entry) {
  const context = actionContext();
  if (!context) return;
  requestedTasks.delete(closingKey(entry.refId));
  save(tasksRepository.undo(context, entry));
  showToast(`${entry.name} — desfeito.`);
}

/** Devolver o desconto de um dia. */
export function undoPenalty(entry: Entry) {
  const context = actionContext();
  if (!context) return;
  save(tasksRepository.undoPenalty(context, entry));
  showToast(`${entry.name} — desconto devolvido.`, `+${formatMoney(entry.value)}`);
}

/** Zerar o custo de uma negativa: só o usuário zera, e com confirmação (R15, SEQ-04). */
export async function resetPenalty(activity: Activity) {
  const uid = useSession.getState().user?.uid;
  if (!uid) return;
  const proceed = await confirm({
    title: `Zerar o custo de "${activity.name}"?`,
    message: `O próximo registro volta a custar ${formatMoney(activity.value)}. O histórico não muda.`,
    confirmLabel: 'Zerar custo',
  });
  if (!proceed) return;
  save(activitiesRepository.resetPenalty(uid, activity.id));
  showToast(`${activity.name} — custo zerado.`);
}

/** Pedido no toque de começar, quando dá para explicar para que serve. */
function askForAlerts() {
  // Com os dois avisos desligados no Perfil, não há o que pedir.
  const notif = useSession.getState().profile?.notif;
  if (notif && !notif.end && !notif.warn5) return;
  requestAlertPermission().catch((error: unknown) => {
    console.warn('Não foi possível pedir a permissão de notificação.', error);
  });
}

/** Comprar e usar agora ou guardar (R4). Devolve o recibo, ou `null` se nada foi comprado. */
export function buyItem(item: ShopItem, useNow: boolean): Receipt | null {
  const context = actionContext();
  const balance = useSession.getState().profile?.balance;
  if (!context || balance === undefined || balance < item.value) return null;
  // Um timer por vez (R5).
  const { timer } = useLedger.getState();
  if (useNow && (!timer || timer.session)) return null;

  if (useNow) askForAlerts();
  const { entryId, write } = useNow
    ? shopRepository.buyAndUse(context, item, balance)
    : shopRepository.buyAndKeep(context, item, balance);
  save(write);
  return buildReceipt({
    entryId,
    item,
    balance,
    at: context.at,
    timeZone: context.timeZone,
    useNow,
  });
}

/** Resgatar uma recompensa avulsa (R20). Devolve o recibo, ou `null` se nada foi resgatado. */
export function redeemItem(item: ShopItem): Receipt | null {
  const context = actionContext();
  const balance = useSession.getState().profile?.balance;
  if (!context || balance === undefined || balance < item.value) return null;
  const { entryId, write } = shopRepository.redeem(context, item, balance);
  save(write);
  return buildReceipt({ entryId, item, balance, at: context.at, timeZone: context.timeZone });
}

/** Começar um item guardado (INV-02). */
export function startFromInventory(item: InventoryItem) {
  const context = actionContext();
  const { timer } = useLedger.getState();
  if (!context || !timer || timer.session) return;
  if (context.at.getTime() - lastStart < START_COOLDOWN_MS) return;
  lastStart = context.at.getTime();
  askForAlerts();
  save(timerRepository.startStored(context, item));
}

/**
 * A sessão que está sendo guardada. Guardar lê o lançamento `use` antes de gravar, e no celular
 * essa leitura vai à rede: enquanto ela não volta, o botão continua na tela. Sem esta trava, um
 * segundo toque (ou Encerrar, ou Pausar) gravava por cima, as regras recusavam o segundo lote e o
 * app mostrava "A mudança foi desfeita".
 */
let stashing: string | null = null;

/** A sessão atual e o contexto da ação, ou `null` sem timer ou com a sessão sendo guardada. */
function currentTimer() {
  const context = actionContext();
  const session = useLedger.getState().timer?.session;
  if (!context || !session || session.id === stashing) return null;
  return { context, session };
}

export function pauseTimer() {
  const current = currentTimer();
  if (!current || current.session.status !== 'running') return;
  const { context, session } = current;
  // No último instante, o que vale é o fim.
  if (isExpired(session, context.at)) return;
  save(timerRepository.pause(context.uid, session, context.at));
}

export function resumeTimer() {
  const current = currentTimer();
  if (!current || current.session.status !== 'paused') return;
  save(timerRepository.resume(current.context.uid, current.session, current.context.at));
}

/** Encerrar antes: registra o tempo usado, sem reembolso (TMR-03, R6). */
export function endTimer() {
  const current = currentTimer();
  if (!current) return;
  const { context, session } = current;
  save(timerRepository.finish(context, session));
  showToast(`${session.itemName} — encerrado.`, formatDuration(usedMinutes(session, context.at)));
}

/**
 * Guardar o resto para depois (feedback do uso real): o tempo usado conta, e os minutos que
 * sobraram voltam ao inventário para começar de novo quando quiser.
 */
export async function stashTimer() {
  const current = currentTimer();
  if (!current) return;
  const { context, session } = current;
  stashing = session.id;
  let done = false;
  try {
    const stashed = await timerRepository.stash(context, session);
    if (!stashed) {
      showToast('Não foi possível guardar o resto. Tente encerrar ou de novo em instantes.');
      return;
    }
    // A trava fica: a sessão sai do cache logo em seguida, e o id dela não volta a ser usado.
    done = true;
    save(stashed.write);
    showToast(
      `${session.itemName} — resto guardado no inventário.`,
      formatDuration(stashed.leftover),
    );
  } catch (error) {
    reportError('Falha ao guardar o resto do timer.', error);
    showToast('Não foi possível guardar o resto. Tente de novo.');
  } finally {
    if (!done) stashing = null;
  }
}

/** Mover uma atividade uma casa para cima ou para baixo na própria lista (ACT-06). */
export function moveActivity(list: readonly Activity[], id: string, direction: -1 | 1) {
  const uid = useSession.getState().user?.uid;
  if (!uid) return;
  const changes = moveInOrder(list, id, direction);
  if (changes.length > 0) save(activitiesRepository.reorder(uid, changes));
}

/**
 * Fecha a sessão que chegou ao fim, com a duração completa. Outro aparelho pode ter fechado
 * antes: a recusa do servidor é esperada e não vira erro na tela.
 */
export function finishExpiredSession(session: Session) {
  const context = actionContext();
  if (!context) return;
  timerRepository.finish(context, session).catch((error: unknown) => {
    console.warn('A sessão já tinha sido encerrada.', error);
  });
}
