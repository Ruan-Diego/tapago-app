/** Desfazer pelo Histórico (R8): a qualquer tempo, mostrando antes o que muda. */
import {
  aliveStreak,
  entryDay,
  formatMoney,
  habitBonusId,
  missionBonusId,
  undoPlan,
  type Activity,
  type Entry,
  type Registration,
  type UndoPlan,
} from '@tapago/core';
import {
  dailyRepository,
  entriesRepository,
  missionsRepository,
  type ActionContext,
} from '@tapago/data';

import { plural } from '@/history/format';
import { confirm } from '@/platform/confirm';
import { useSession } from '@/session/store';

import { actionContext, actionDay, revertRegistration, undoPenalty, undoTask } from './actions';
import { useLedger } from './store';
import { showToast } from './toast';
import { takeUndo } from './undo';

/**
 * Bônus são estornados junto com o registro que os pagou. Compras não voltam: o lazer pode já ter
 * sido usado (R8).
 */
export function canRevert(entry: Entry): boolean {
  return entry.type === 'earn' || entry.type === 'loss' || entry.type === 'penalty';
}

/** Lançamentos com o desfazer em andamento: ler o dia do registro pode ir à rede. */
const reverting = new Set<string>();

/** Pergunta, com o saldo de antes e de depois. `change` é quanto o saldo muda, em centavos. */
function ask(entry: Entry, change: number, notes: readonly string[]): Promise<boolean> {
  const balance = useSession.getState().profile?.balance ?? 0;
  const after = balance + change;
  const message = [
    `O saldo vai de ${formatMoney(balance)} para ${formatMoney(after)}.`,
    ...notes,
    after < 0 && after < balance
      ? 'Parte desse dinheiro já foi gasta: o saldo fica negativo até você ganhar de novo.'
      : null,
    'O lançamento continua no Histórico, marcado como desfeito.',
  ];
  return confirm({
    title: `Desfazer "${entry.name}"?`,
    message: message.filter(Boolean).join(' '),
    confirmLabel: 'Desfazer',
  });
}

/**
 * O registro com os bônus do dia dele e o plano para desfazer, ou `null` se falta o que ler. O dia
 * é lido agora, porque a cópia do Histórico pode ser antiga, e os bônus vêm do livro-caixa, porque
 * o valor do hábito pode ter mudado desde então.
 */
async function planFor(context: ActionContext, entry: Entry) {
  const { activities } = useLedger.getState();
  const activity = activities?.find((candidate) => candidate.id === entry.refId);
  const date = entryDay(entry, context.timeZone);
  const daily = activity ? await dailyRepository.get(context.uid, date) : null;
  if (!activity || !daily) return null;

  const bonuses: Entry[] = [];
  const readBonus = async (id: string) => {
    const bonus = await entriesRepository.get(context.uid, id);
    if (bonus) bonuses.push(bonus);
  };
  if ((daily.bonuses[activity.id] ?? 0) > 0) {
    await readBonus(habitBonusId(activity.id, date, daily.undone[activity.id] ?? 0));
  }
  const mission = entry.type === 'earn' ? await missionsRepository.get(context.uid, date) : null;
  if (mission?.completedAt && mission.activities.some(({ id }) => id === activity.id)) {
    await readBonus(missionBonusId(date, mission.reversals ?? 0));
  }

  const registration: Registration = { entry, bonuses };
  const plan = undoPlan(registration, {
    activity,
    daily,
    mission: mission ?? undefined,
    timeZone: context.timeZone,
  });
  return { activity, registration, plan };
}

/** O que muda além do saldo, para a confirmação. */
function notesFor(activity: Activity, plan: UndoPlan, today: string): string[] {
  const notes: string[] = [];
  const bonus = plan.bonuses.reduce((sum, { value }) => sum + value, 0);
  if (bonus > 0) notes.push(`Inclui ${formatMoney(bonus)} de bônus que dependia deste registro.`);
  if (plan.streak !== undefined && aliveStreak(activity.streak, today) > 0) {
    const days = plan.streak ? aliveStreak(plan.streak, today) : 0;
    notes.push(
      days > 0
        ? `A sequência fica em ${plural(days, 'dia', 'dias')}.`
        : 'A sequência volta ao início.',
    );
  }
  if (plan.revertPenalty) notes.push('O próximo registro volta a custar um passo a menos.');
  return notes;
}

async function revertActivity(context: ActionContext, entry: Entry) {
  const found = await planFor(context, entry);
  if (!found) {
    showToast('Não foi possível ler o dia deste registro. Confira a conexão e tente de novo.');
    return;
  }
  const { activity, registration, plan } = found;
  const bonus = plan.bonuses.reduce((sum, { value }) => sum + value, 0);
  const change = entry.type === 'loss' ? entry.value : -(entry.value + bonus);
  if (!(await ask(entry, change, notesFor(activity, plan, actionDay(context))))) return;
  // O aviso de um registro recente ainda pode estar na tela oferecendo o mesmo desfazer.
  takeUndo(entry.id);
  // O horário do estorno é o da confirmação.
  revertRegistration(actionContext() ?? context, registration, plan);
}

async function revertTaskEntry(context: ActionContext, entry: Entry) {
  if (entry.type === 'penalty') {
    if (await ask(entry, entry.value, ['Este dia não é descontado de novo.'])) undoPenalty(entry);
    return;
  }
  const reopens = entryDay(entry, context.timeZone) >= actionDay(context);
  const note = reopens
    ? 'A tarefa volta para a lista de hoje.'
    : 'A tarefa já passou do dia e não volta para a lista.';
  if (!(await ask(entry, -entry.value, [note]))) return;
  takeUndo(entry.id);
  undoTask(entry);
}

export async function revertEntry(entry: Entry) {
  const context = actionContext();
  if (!context || !canRevert(entry) || reverting.has(entry.id)) return;
  reverting.add(entry.id);
  try {
    if (entry.type === 'penalty' || entry.task) await revertTaskEntry(context, entry);
    else await revertActivity(context, entry);
  } catch (error) {
    console.warn('Falha ao ler o dia do registro.', error);
    showToast('Não foi possível desfazer agora. Confira a conexão e tente de novo.');
  } finally {
    reverting.delete(entry.id);
  }
}
