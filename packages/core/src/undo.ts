/** Desfazer um registro (R8): o que estornar e o que voltar atrás. */
import { addDays, daysBetween } from './days';
import { habitBonusId } from './habits';
import {
  entryDay,
  habitBonusEntry,
  missionBonusEntry,
  type Activity,
  type Daily,
  type Entry,
  type Mission,
  type Streak,
} from './ledger';
import { missionBonusId } from './missions';

/** Por quanto tempo o aviso do registro oferece o desfazer (ACT-05). Depois, só pelo Histórico. */
export const UNDO_WINDOW_MS = 10_000;

/** O registro a desfazer. */
export interface Registration {
  /** O lançamento `earn` ou `loss` criado. */
  entry: Entry;
  /** Os bônus já conhecidos do dia dele: os pagos junto, ou os lidos do livro-caixa. */
  bonuses: Entry[];
}

export interface UndoState {
  /** A atividade como está agora, já com o registro. */
  activity: Activity;
  /** O agregado do dia do registro, já com ele. */
  daily: Daily | undefined;
  /** A missão do dia do registro. */
  mission: Mission | undefined;
  timeZone: string;
}

export interface UndoPlan {
  /** A sequência a restaurar, `null` para apagar ou `undefined` para não mexer. */
  streak?: Streak | null;
  /** Se a contagem da negativa volta um passo. */
  revertPenalty: boolean;
  /** Os bônus que deixam de valer sem o registro. */
  bonuses: Entry[];
}

/**
 * A sequência quando o dia `date` fica sem registro: `null` se ela acaba, `undefined` se o dia não
 * faz parte dela. No meio da sequência, sobram os dias que vieram depois; o que eles já pagaram
 * não muda.
 */
export function streakWithout(streak: Streak, date: string): Streak | null | undefined {
  const after = daysBetween(date, streak.lastDay);
  if (after < 0 || after >= streak.days) return undefined;
  if (after > 0) return { days: after, lastDay: streak.lastDay };
  return streak.days > 1 ? { days: streak.days - 1, lastDay: addDays(date, -1) } : null;
}

/**
 * O que desfazer junto com o registro, na hora ou dias depois. A sequência é refeita quando o dia
 * fica sem registro; a escalada volta um passo, a não ser que o custo tenha sido zerado depois; os bônus de hábito e
 * de missão são estornados quando a condição deixa de valer.
 */
export function undoPlan(
  { entry, bonuses }: Registration,
  { activity, daily, mission, timeZone }: UndoState,
): UndoPlan {
  const date = entryDay(entry, timeZone);
  const remaining = Math.max(0, (daily?.counts[entry.refId] ?? 1) - 1);
  const plan: UndoPlan = { revertPenalty: false, bonuses: [] };

  if (entry.type === 'loss') {
    // Zerado depois do registro, a contagem atual é de outro ciclo. Nos zeramentos antigos, sem
    // data, o sinal é a contagem estar abaixo do nível do registro.
    const { penaltyCount, penaltyResetAt } = activity;
    const resetAfter = penaltyResetAt !== undefined && penaltyResetAt >= entry.at;
    plan.revertPenalty = !resetAfter && penaltyCount >= (entry.level ?? 1);
    return plan;
  }

  if (remaining === 0 && activity.streak) plan.streak = streakWithout(activity.streak, date);

  const habitBonus = habitBonusToUndo();
  if (habitBonus) plan.bonuses.push(habitBonus);
  const missionBonus = missionBonusToUndo();
  if (missionBonus) plan.bonuses.push(missionBonus);
  return plan;

  function habitBonusToUndo(): Entry | null {
    const requested = bonuses.find((bonus) => bonus.source === 'habit');
    if (requested) return remaining < (requested.target ?? 1) ? requested : null;
    // Pago por outro registro do dia (ou por outro aparelho).
    const { habit } = activity;
    if (!habit || remaining >= habit.target || (daily?.bonuses[entry.refId] ?? 0) <= 0) return null;
    const id = habitBonusId(activity.id, date, daily?.undone[activity.id] ?? 0);
    return { ...habitBonusEntry({ ...activity, habit }, entry.at, entry.deviceId), id };
  }

  function missionBonusToUndo(): Entry | null {
    if (remaining > 0) return null;
    const requested = bonuses.find((bonus) => bonus.source === 'mission');
    if (requested) return requested;
    if (!mission?.completedAt || !mission.activities.some(({ id }) => id === entry.refId)) {
      return null;
    }
    const id = missionBonusId(mission.date, mission.reversals ?? 0);
    return { ...missionBonusEntry(mission, mission.completedAt, entry.deviceId), id };
  }
}
