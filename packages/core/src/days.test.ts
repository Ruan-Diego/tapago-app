import { describe, expect, it } from 'vitest';

import { dayKey, daysBetween } from './days';

const timeZone = 'America/Sao_Paulo';

describe('hora em que o dia começa (R19)', () => {
  // Em São Paulo (UTC-3).
  const at = (hour: string) => new Date(`2026-11-26T${hour}:00-03:00`);

  it.each([
    ['00:00', 0, '2026-11-26'],
    ['00:00', 3, '2026-11-25'],
    ['02:59', 3, '2026-11-25'],
    ['03:00', 3, '2026-11-26'],
    ['23:59', 3, '2026-11-26'],
    ['11:59', 12, '2026-11-25'],
  ])('às %s, com o dia começando às %ih, é %s', (hour, start, expected) => {
    expect(dayKey(at(hour), timeZone, start)).toBe(expected);
  });

  it('atravessa a virada do mês e do ano', () => {
    expect(dayKey(new Date('2027-01-01T01:00:00-03:00'), timeZone, 4)).toBe('2026-12-31');
  });
});

describe('daysBetween', () => {
  it('conta os dias, com sinal', () => {
    expect(daysBetween('2026-11-28', '2026-12-01')).toBe(3);
    expect(daysBetween('2026-12-01', '2026-11-28')).toBe(-3);
    expect(daysBetween('2026-12-01', '2026-12-01')).toBe(0);
  });
});
