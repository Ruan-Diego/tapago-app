import { z } from 'zod';

import { activityKindSchema, shopItemKindSchema } from './ledger';
import { LIMITS } from './limits';
import { formatMoney } from './money';
import { parseTimeOfDay } from './reminders';

/** Lê um valor digitado em reais ("18", "18,50", "1.000") e devolve centavos, ou `null`. */
export function parseReais(text: string): number | null {
  const trimmed = text.trim().replace(/^R\$\s*/, '');
  // Ponto só vale como separador de milhar ("1.000") ou, sozinho, como vírgula ("18.50").
  const normalized = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(trimmed)
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

/** Centavos como texto de campo: 1800 → "18", 1850 → "18,50". */
export function reaisInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');
}

const name = z
  .string()
  .trim()
  .min(1, 'Dê um nome.')
  .max(LIMITS.nameMax, `Use até ${LIMITS.nameMax} caracteres.`);

const value = z.string().transform((text, context) => {
  const cents = parseReais(text);
  if (cents === null || cents < LIMITS.valueMin || cents > LIMITS.valueMax) {
    context.addIssue({
      code: 'custom',
      message: `Use um valor entre ${formatMoney(LIMITS.valueMin)} e ${formatMoney(LIMITS.valueMax)}.`,
    });
    return z.NEVER;
  }
  return cents;
});

const MINUTES_MESSAGE = `Use de ${LIMITS.minutesMin} a ${LIMITS.minutesMax} minutos.`;

function parseMinutes(text: string): number | null {
  const number = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
  return number < LIMITS.minutesMin || number > LIMITS.minutesMax ? null : number;
}

const minutes = z.string().transform((text, context) => {
  const number = parseMinutes(text);
  if (number === null) {
    context.addIssue({ code: 'custom', message: MINUTES_MESSAGE });
    return z.NEVER;
  }
  return number;
});

/** Aumento por dia de sequência sugerido ao criar uma atividade positiva (SEQ-01). */
export const DEFAULT_STREAK_STEP = 1000;

/** Vazio conta como zero. */
function parseStreakStep(text: string): number | null {
  const cents = text.trim() === '' ? 0 : parseReais(text);
  return cents === null || cents > LIMITS.valueMax ? null : cents;
}

/** "3" → 3; `null` fora da faixa. O formulário o usa para saber quantos horários pedir. */
export function parseHabitTarget(text: string): number | null {
  const target = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
  return target < LIMITS.habitTargetMin || target > LIMITS.habitTargetMax ? null : target;
}

function parseHabitBonus(text: string): number | null {
  const cents = parseReais(text);
  return cents === null || cents < LIMITS.valueMin || cents > LIMITS.valueMax ? null : cents;
}

export const activityFormSchema = z
  .object({
    kind: activityKindSchema,
    name,
    description: z
      .string()
      .trim()
      .max(LIMITS.descriptionMax, `Use até ${LIMITS.descriptionMax} caracteres.`),
    value,
    minutes,
    streakStep: z.string(),
    isHabit: z.boolean(),
    habitTarget: z.string(),
    habitBonus: z.string(),
    hasReminders: z.boolean().default(false),
    /** Pode ter mais horários que a meta: só os primeiros contam. */
    reminderTimes: z.array(z.string()).default([]),
  })
  .superRefine(
    (input, context) => {
      // Negativa não tem aumento nem hábito: o que ficou nesses campos é ignorado.
      if (input.kind !== 'positive') return;
      const invalid = (path: string, message: string) =>
        context.addIssue({ code: 'custom', path: [path], message });
      if (parseStreakStep(input.streakStep) === null) {
        invalid('streakStep', `Use um valor de R$ 0 a ${formatMoney(LIMITS.valueMax)}.`);
      }
      if (!input.isHabit) return;
      const target = parseHabitTarget(input.habitTarget);
      if (target === null) {
        invalid('habitTarget', `Use de ${LIMITS.habitTargetMin} a ${LIMITS.habitTargetMax} vezes.`);
      }
      if (parseHabitBonus(input.habitBonus) === null) {
        invalid(
          'habitBonus',
          `Use um valor entre ${formatMoney(LIMITS.valueMin)} e ${formatMoney(LIMITS.valueMax)}.`,
        );
      }
      if (!input.hasReminders || target === null) return;
      const seen = new Set<string>();
      for (let index = 0; index < target; index += 1) {
        const time = parseTimeOfDay(input.reminderTimes?.[index] ?? '');
        const path = ['reminderTimes', index];
        if (time === null) {
          context.addIssue({ code: 'custom', path, message: 'Use um horário como 08:30.' });
        } else if (seen.has(time)) {
          context.addIssue({ code: 'custom', path, message: 'Este horário já foi usado.' });
        } else {
          seen.add(time);
        }
      }
    },
    // Os erros destes campos aparecem junto com os dos outros, e não em uma segunda tentativa.
    { when: () => true },
  )
  .transform((input) => {
    const { streakStep, isHabit, habitTarget, habitBonus, hasReminders, reminderTimes, ...rest } =
      input;
    const positive = rest.kind === 'positive';
    const target = parseHabitTarget(habitTarget);
    const bonus = parseHabitBonus(habitBonus);
    const reminders = hasReminders
      ? reminderTimes
          .slice(0, target ?? 0)
          .flatMap((text) => parseTimeOfDay(text) ?? [])
          .sort()
      : [];
    const habit =
      target === null || bonus === null
        ? null
        : { target, bonus, ...(reminders.length > 0 ? { reminders } : {}) };
    return {
      ...rest,
      streakStep: positive ? (parseStreakStep(streakStep) ?? 0) : 0,
      habit: positive && isHabit ? habit : null,
    };
  });

/** A recompensa avulsa não tem tempo (R20): o que ficou no campo da duração é ignorado. */
export const shopItemFormSchema = z
  .object({ kind: shopItemKindSchema.default('timed'), name, value, minutes: z.string() })
  .superRefine(
    (input, context) => {
      if (input.kind === 'single' || parseMinutes(input.minutes) !== null) return;
      context.addIssue({ code: 'custom', path: ['minutes'], message: MINUTES_MESSAGE });
    },
    { when: () => true },
  )
  .transform((input) => ({
    ...input,
    minutes: input.kind === 'single' ? 0 : (parseMinutes(input.minutes) ?? LIMITS.minutesMin),
  }));

/** Tarefa do dia (R21). */
export const taskFormSchema = z.object({ name, value, minutes });

const weeklyGoal = z.string().transform((text, context) => {
  // Vazio ou zero: sem meta.
  const cents = text.trim() === '' ? 0 : parseReais(text);
  if (cents === null || cents > LIMITS.weeklyGoalMax) {
    context.addIssue({
      code: 'custom',
      message: `Use um valor até ${formatMoney(LIMITS.weeklyGoalMax)}, ou 0 para ficar sem meta.`,
    });
    return z.NEVER;
  }
  return cents;
});

/** Nome, frase e meta semanal (PROF-01, PROF-02). */
export const profileFormSchema = z.object({
  name,
  bio: z.string().trim().max(LIMITS.descriptionMax, `Use até ${LIMITS.descriptionMax} caracteres.`),
  weeklyGoal,
});

/** O que os campos guardam (texto) e o que sai validado (centavos e minutos). */
export type ActivityFormInput = z.input<typeof activityFormSchema>;
export type ActivityValues = z.output<typeof activityFormSchema>;
export type ShopItemFormInput = z.input<typeof shopItemFormSchema>;
export type ShopItemValues = z.output<typeof shopItemFormSchema>;
export type TaskFormInput = z.input<typeof taskFormSchema>;
export type TaskValues = z.output<typeof taskFormSchema>;
export type ProfileFormInput = z.input<typeof profileFormSchema>;
export type ProfileValues = z.output<typeof profileFormSchema>;
