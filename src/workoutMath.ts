// Small helpers for the workout logger: plate math, "vs last time" and the rest timer default.
import type { SetEntry, WorkoutExercise } from './store';
import { kgToLb, Units } from './units';

/** Lifts normally done with a straight barbell, so plate math makes sense. */
const BARBELL = new Set([
  'Hip Thrust',
  'Barbell Back Squat',
  'Romanian Deadlift',
  'Conventional Deadlift',
  'Sumo Deadlift',
  'Good Morning',
  'Barbell Bench Press',
  'Overhead Press',
]);

export const usesBarbell = (name: string) => BARBELL.has(name);

const PLATES = { us: [45, 35, 25, 10, 5, 2.5], metric: [25, 20, 15, 10, 5, 2.5, 1.25] };
const BAR = { us: 45, metric: 20 };

/**
 * What to load for a barbell weight, naming the bar: "45 lb bar + 45 & 10 lb plates each side".
 * Undefined when the weight is the empty bar or less, or can't be made with standard plates.
 */
export function plateMath(weightKg: number | undefined, units: Units): string | undefined {
  if (!weightKg) return undefined;
  const unit = units === 'us' ? 'lb' : 'kg';
  const total = units === 'us' ? Math.round(kgToLb(weightKg) * 2) / 2 : Math.round(weightKg * 4) / 4;
  const bar = BAR[units];
  if (total < bar) return undefined;
  if (total === bar) return `Just the ${bar} ${unit} bar`;
  let side = (total - bar) / 2;
  const used: number[] = [];
  for (const p of PLATES[units]) {
    while (side >= p - 1e-6) {
      used.push(p);
      side -= p;
    }
  }
  if (side > 0.01) return undefined;
  const list = used.length === 1 ? `${used[0]} ${unit} plate` : `${used.slice(0, -1).join(', ')} & ${used[used.length - 1]} ${unit} plates`;
  return `${bar} ${unit} bar + ${list} each side`;
}

/** Heaviest finished working set's weight. */
const topWeight = (sets: SetEntry[]) => sets.reduce((m, s) => (s.done && !s.warmup && s.weightKg ? Math.max(m, s.weightKg) : m), 0);

/** "+10" (in the person's units) when today's top weight beats last time's, otherwise undefined. */
export function gainVsLast(ex: WorkoutExercise, previous: SetEntry[] | undefined, units: Units): number | undefined {
  if (!previous?.length || ex.kind !== 'weighted') return undefined;
  const now = topWeight(ex.sets);
  const before = previous.reduce((m, s) => (s.weightKg ? Math.max(m, s.weightKg) : m), 0);
  if (!now || !before || now <= before + 0.01) return undefined;
  const diff = now - before;
  return units === 'us' ? Math.round(kgToLb(diff) * 2) / 2 : Math.round(diff * 4) / 4;
}

/** Rest seconds for an exercise: its own setting, else the global one; 0 means off. */
export function restFor(ex: WorkoutExercise, global: { on: boolean; sec: number }) {
  if (ex.restSec != null) return ex.restSec;
  return global.on ? global.sec : 0;
}

export const REST_CHOICES = [60, 90, 120, 180, 0];

export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.floor(sec % 60))).padStart(2, '0')}`;
