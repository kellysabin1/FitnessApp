// Everything the Progress page measures. Pure functions over the phone's data (no network), so they're
// cheap to run on each render and easy to test. Weights are kg here; the screen converts for display.
import { findExercise } from './exercises';
import { counts, epley1RM, finished, isWorkingSet, workoutDurationMin, workoutVolumeKg } from './stats';
import { type BodyEntry, healthForDate, type HealthDay, todayKey, type Workout } from './store';

const DAY = 86400000;
export const addDays = (d: Date, n: number) => new Date(+d + n * DAY);
/** Monday of the week a date falls in, as YYYY-MM-DD. */
export function weekStart(d: Date) {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return todayKey(x);
}
const dateOf = (key: string) => new Date(key + 'T12:00');
const dayOf = (w: Workout) => todayKey(new Date(w.startedAt));

/** Body regions for the training-mix and "not trained lately" views. */
export const REGION_OF: Record<string, string> = {
  Glutes: 'Glutes',
  Legs: 'Legs',
  Quads: 'Legs',
  Hamstrings: 'Legs',
  Calves: 'Legs',
  'Posterior chain': 'Legs',
  Hips: 'Legs',
  'Hip flexors': 'Legs',
  Back: 'Back',
  'Rear delts': 'Back',
  Chest: 'Chest',
  Shoulders: 'Shoulders',
  Biceps: 'Arms',
  Triceps: 'Arms',
  Core: 'Core',
  Obliques: 'Core',
  Spine: 'Core',
  'Full body': 'Full body',
  Cardio: 'Cardio',
  Recovery: 'Mobility',
};
export const STRENGTH_REGIONS = ['Glutes', 'Legs', 'Back', 'Chest', 'Shoulders', 'Arms', 'Core'];

export function regionOf(name: string, category: string): string {
  const def = findExercise(name);
  if (def?.muscle && REGION_OF[def.muscle]) return REGION_OF[def.muscle];
  if (category === 'cardio') return 'Cardio';
  if (category === 'mobility') return 'Mobility';
  if (category === 'pilates') return 'Core';
  return 'Other';
}

export interface PeriodTotals {
  workouts: number;
  activeDays: number;
  sets: number;
  reps: number;
  volumeKg: number;
  minutes: number;
  avgMinutes: number;
  prs: number;
  avgSteps?: number;
  avgMood?: number;
}

/** Totals for workouts that started in [from, to). */
export function totals(workouts: Workout[], health: Record<string, HealthDay>, from: Date, to: Date, prDates?: string[]): PeriodTotals {
  const ws = finished(workouts).filter((w) => +new Date(w.startedAt) >= +from && +new Date(w.startedAt) < +to);
  let sets = 0;
  let reps = 0;
  for (const w of ws)
    for (const e of w.exercises)
      for (const s of e.sets)
        if (counts(s)) {
          sets++;
          reps += s.reps ?? 0;
        }
  const minutes = ws.reduce((n, w) => n + workoutDurationMin(w), 0);
  const steps: number[] = [];
  for (let d = new Date(from); +d < +to && +d <= Date.now(); d = addDays(d, 1)) {
    const v = healthForDate(health, todayKey(d)).steps;
    if (v != null) steps.push(v);
  }
  const moods = ws.map((w) => w.mood).filter((m): m is number => m != null);
  const fk = todayKey(from);
  const tk = todayKey(to);
  return {
    workouts: ws.length,
    activeDays: new Set(ws.map(dayOf)).size,
    sets,
    reps,
    volumeKg: ws.reduce((n, w) => n + workoutVolumeKg(w), 0),
    minutes,
    avgMinutes: ws.length ? Math.round(minutes / ws.length) : 0,
    prs: prDates ? prDates.filter((d) => d >= fk && d < tk).length : 0,
    avgSteps: steps.length ? Math.round(steps.reduce((a, b) => a + b, 0) / steps.length) : undefined,
    avgMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : undefined,
  };
}

/** Every time an exercise's best estimated 1RM went up (the first session sets the baseline, not a PR). */
export function prEvents(workouts: Workout[]) {
  const best = new Map<string, number>();
  const events: { date: string; name: string; e1rmKg: number; weightKg: number; reps: number }[] = [];
  for (const w of [...finished(workouts)].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    for (const e of w.exercises) {
      let top: { e1: number; weightKg: number; reps: number } | undefined;
      for (const s of e.sets) {
        if (!counts(s) || !s.weightKg || !s.reps) continue;
        const e1 = epley1RM(s.weightKg, s.reps);
        if (!top || e1 > top.e1) top = { e1, weightKg: s.weightKg, reps: s.reps };
      }
      if (!top) continue;
      const prev = best.get(e.name);
      if (prev != null && top.e1 > prev + 0.01)
        events.push({ date: dayOf(w), name: e.name, e1rmKg: top.e1, weightKg: top.weightKg, reps: top.reps });
      if (prev == null || top.e1 > prev) best.set(e.name, top.e1);
    }
  }
  return events;
}

export interface WeekRow {
  week: string; // Monday YYYY-MM-DD
  workouts: number;
  volumeKg: number;
  sets: number;
  minutes: number;
  avgMinutes: number;
  avgMood?: number;
  avgSteps?: number;
}

/** One row per week (oldest first) for the last n weeks, including this one. */
export function weekly(workouts: Workout[], health: Record<string, HealthDay>, n: number): WeekRow[] {
  const thisWeek = dateOf(weekStart(new Date()));
  const rows: WeekRow[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const from = addDays(thisWeek, -7 * i);
    from.setHours(0, 0, 0, 0);
    const t = totals(workouts, health, from, addDays(from, 7));
    rows.push({
      week: todayKey(from),
      workouts: t.workouts,
      volumeKg: t.volumeKg,
      sets: t.sets,
      minutes: t.minutes,
      avgMinutes: t.avgMinutes,
      avgMood: t.avgMood,
      avgSteps: t.avgSteps,
    });
  }
  return rows;
}

/** Workouts per calendar day for the heatmap: day → count. */
export function workoutsByDay(workouts: Workout[]) {
  const out: Record<string, number> = {};
  for (const w of finished(workouts)) out[dayOf(w)] = (out[dayOf(w)] ?? 0) + 1;
  return out;
}

/** Current and longest runs of consecutive training days, and of weeks that hit the weekly goal. */
export function streaks(workouts: Workout[], weeklyGoal: number) {
  const days = new Set(Object.keys(workoutsByDay(workouts)));
  const sorted = [...days].sort();
  let longestDays = 0;
  let run = 0;
  let prev: string | undefined;
  for (const d of sorted) {
    run = prev && todayKey(addDays(dateOf(prev), 1)) === d ? run + 1 : 1;
    longestDays = Math.max(longestDays, run);
    prev = d;
  }
  let currentDays = 0;
  let d = new Date();
  if (!days.has(todayKey(d))) d = addDays(d, -1); // today not trained yet doesn't break it
  while (days.has(todayKey(d))) {
    currentDays++;
    d = addDays(d, -1);
  }
  const perWeek: Record<string, number> = {};
  for (const w of finished(workouts)) perWeek[weekStart(new Date(w.startedAt))] = (perWeek[weekStart(new Date(w.startedAt))] ?? 0) + 1;
  const weeks = Object.keys(perWeek).sort();
  let longestWeeks = 0;
  run = 0;
  let pw: string | undefined;
  for (const wk of weeks) {
    if ((perWeek[wk] ?? 0) < weeklyGoal) {
      run = 0;
      pw = wk;
      continue;
    }
    run = pw && todayKey(addDays(dateOf(pw), 7)) === wk && (perWeek[pw] ?? 0) >= weeklyGoal ? run + 1 : 1;
    longestWeeks = Math.max(longestWeeks, run);
    pw = wk;
  }
  let currentWeeks = 0;
  let wk = dateOf(weekStart(new Date()));
  if ((perWeek[todayKey(wk)] ?? 0) < weeklyGoal) wk = addDays(wk, -7); // this week still in progress
  while ((perWeek[todayKey(wk)] ?? 0) >= weeklyGoal) {
    currentWeeks++;
    wk = addDays(wk, -7);
  }
  const firstWeek = weeks[0];
  let totalWeeks = 0;
  let hitWeeks = 0;
  if (firstWeek) {
    for (let x = dateOf(firstWeek); todayKey(x) < weekStart(new Date()); x = addDays(x, 7)) {
      totalWeeks++;
      if ((perWeek[todayKey(x)] ?? 0) >= weeklyGoal) hitWeeks++;
    }
  }
  return { currentDays, longestDays, currentWeeks, longestWeeks, goalHitRate: totalWeeks ? hitWeeks / totalWeeks : undefined };
}

/** Workouts by weekday (Mon..Sun) and by time of day, for workouts since `from`. */
export function rhythm(workouts: Workout[], from: Date) {
  const weekday = [0, 0, 0, 0, 0, 0, 0];
  const tod = { Morning: 0, Midday: 0, Afternoon: 0, Evening: 0, Night: 0 };
  const moodByTod: Record<string, number[]> = {};
  for (const w of finished(workouts)) {
    const t = new Date(w.startedAt);
    if (+t < +from) continue;
    weekday[(t.getDay() + 6) % 7]++;
    const h = t.getHours();
    const k = h < 5 ? 'Night' : h < 11 ? 'Morning' : h < 14 ? 'Midday' : h < 18 ? 'Afternoon' : h < 22 ? 'Evening' : 'Night';
    tod[k as keyof typeof tod]++;
    if (w.mood != null) (moodByTod[k] ??= []).push(w.mood);
  }
  let bestTime: { slot: string; mood: number } | undefined;
  for (const [slot, ms] of Object.entries(moodByTod)) {
    if (ms.length < 2) continue;
    const avg = ms.reduce((a, b) => a + b, 0) / ms.length;
    if (!bestTime || avg > bestTime.mood) bestTime = { slot, mood: avg };
  }
  return { weekday, tod, bestTime };
}

/** Working sets by body region, rep ranges, set types and the most-done exercises, since `from`. */
export function trainingMix(workouts: Workout[], from: Date) {
  const regions: Record<string, number> = {};
  const exercises: Record<string, number> = {};
  const repRanges = { '1–5 · strength': 0, '6–12 · muscle': 0, '13+ · endurance': 0 };
  const kinds = { working: 0, toFailure: 0, drop: 0, warmup: 0 };
  let supersetted = 0;
  let exerciseCount = 0;
  for (const w of finished(workouts)) {
    if (+new Date(w.startedAt) < +from) continue;
    for (const e of w.exercises) {
      const done = e.sets.filter((s) => s.done);
      if (!done.length) continue;
      exerciseCount++;
      if (e.supersetId) supersetted++;
      exercises[e.name] = (exercises[e.name] ?? 0) + 1;
      for (const s of done) {
        if (s.warmup) {
          kinds.warmup++;
          continue;
        }
        if (s.type === 'drop') kinds.drop++;
        else if (s.type === 'failure') kinds.toFailure++;
        else kinds.working++;
        const r = regionOf(e.name, e.category);
        regions[r] = (regions[r] ?? 0) + 1;
        if (s.reps && e.category === 'strength') {
          if (s.reps <= 5) repRanges['1–5 · strength']++;
          else if (s.reps <= 12) repRanges['6–12 · muscle']++;
          else repRanges['13+ · endurance']++;
        }
      }
    }
  }
  const top = Object.entries(exercises)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  return { regions, repRanges, kinds, top, supersetShare: exerciseCount ? supersetted / exerciseCount : 0 };
}

/** Strength regions not trained for `days` or more (or never), with how long it's been. */
export function neglected(workouts: Workout[], days = 10) {
  const last: Record<string, string> = {};
  for (const w of finished(workouts))
    for (const e of w.exercises) {
      if (!e.sets.some(counts)) continue;
      const r = regionOf(e.name, e.category);
      const d = dayOf(w);
      if (!last[r] || d > last[r]) last[r] = d;
    }
  const today = todayKey();
  return STRENGTH_REGIONS.map((r) => ({
    region: r,
    days: last[r] ? Math.round((+dateOf(today) - +dateOf(last[r])) / DAY) : undefined,
  })).filter((x) => x.days == null || x.days >= days);
}

/** Best estimated 1RM per session for one exercise (oldest first). */
export function strengthSeries(workouts: Workout[], name: string) {
  const out: { date: string; e1rmKg: number; topWeightKg: number; reps: number }[] = [];
  for (const w of [...finished(workouts)].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const e = w.exercises.find((x) => x.name === name);
    if (!e) continue;
    let best: (typeof out)[number] | undefined;
    for (const s of e.sets) {
      if (!counts(s) || !isWorkingSet(s) || !s.weightKg || !s.reps) continue;
      const e1 = epley1RM(s.weightKg, s.reps);
      if (!best || e1 > best.e1rmKg) best = { date: dayOf(w), e1rmKg: e1, topWeightKg: s.weightKg, reps: s.reps };
    }
    if (best) out.push(best);
  }
  return out;
}

/** Weighted exercises done in at least 2 sessions, most frequent first — the strength-chart picker. */
export function trackedLifts(workouts: Workout[]) {
  const n: Record<string, number> = {};
  for (const w of finished(workouts))
    for (const e of w.exercises) if (e.sets.some((s) => counts(s) && s.weightKg && s.reps)) n[e.name] = (n[e.name] ?? 0) + 1;
  return Object.entries(n)
    .filter(([, k]) => k >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
}

/** All-time records and totals — the fun numbers. */
export function lifetime(workouts: Workout[]) {
  const ws = finished(workouts);
  let volume = 0;
  let reps = 0;
  let sets = 0;
  let minutes = 0;
  let heaviest: { name: string; weightKg: number; reps: number; date: string } | undefined;
  let longest: { title: string; minutes: number; date: string } | undefined;
  let biggest: { title: string; volumeKg: number; date: string } | undefined;
  let distanceKm = 0;
  for (const w of ws) {
    const v = workoutVolumeKg(w);
    volume += v;
    const m = workoutDurationMin(w);
    minutes += m;
    if (!longest || m > longest.minutes) longest = { title: w.title, minutes: m, date: dayOf(w) };
    if (v && (!biggest || v > biggest.volumeKg)) biggest = { title: w.title, volumeKg: v, date: dayOf(w) };
    for (const e of w.exercises)
      for (const s of e.sets) {
        if (!counts(s)) continue;
        sets++;
        reps += s.reps ?? 0;
        distanceKm += s.distanceKm ?? 0;
        if (s.weightKg && (!heaviest || s.weightKg > heaviest.weightKg))
          heaviest = { name: e.name, weightKg: s.weightKg, reps: s.reps ?? 0, date: dayOf(w) };
      }
  }
  const first = ws.length ? ws.reduce((a, b) => (a.startedAt < b.startedAt ? a : b)).startedAt : undefined;
  return { workouts: ws.length, volumeKg: volume, reps, sets, minutes, distanceKm, heaviest, longest, biggest, since: first };
}

/** Daily steps for the last n days (oldest first), with a 7-day rolling average. */
export function stepsSeries(health: Record<string, HealthDay>, n: number) {
  const out: { date: string; steps?: number; avg7?: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = todayKey(addDays(new Date(), -i));
    out.push({ date, steps: healthForDate(health, date).steps });
  }
  for (let i = 0; i < out.length; i++) {
    const win = out
      .slice(Math.max(0, i - 6), i + 1)
      .map((x) => x.steps)
      .filter((x): x is number => x != null);
    if (win.length >= 3) out[i].avg7 = win.reduce((a, b) => a + b, 0) / win.length;
  }
  return out;
}

/** Average steps by weekday (Mon..Sun) over the last n days. */
export function stepsByWeekday(health: Record<string, HealthDay>, n = 90) {
  const sum = [0, 0, 0, 0, 0, 0, 0];
  const cnt = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const d = addDays(new Date(), -i);
    const v = healthForDate(health, todayKey(d)).steps;
    if (v == null) continue;
    const k = (d.getDay() + 6) % 7;
    sum[k] += v;
    cnt[k]++;
  }
  return sum.map((s, i) => (cnt[i] ? Math.round(s / cnt[i]) : 0));
}

/** A body measurement over time with a 7-entry rolling average and the weekly rate of change. */
export function bodyTrend(body: BodyEntry[], field: 'weightKg' | 'bodyFatPct' | 'waistCm' | 'hipsCm', days: number) {
  const cutoff = todayKey(addDays(new Date(), -days));
  const pts = body.filter((b) => b[field] != null && b.date >= cutoff).map((b) => ({ date: b.date, value: b[field] as number }));
  const avg = pts.map((p, i) => {
    const win = pts.slice(Math.max(0, i - 6), i + 1);
    return win.reduce((a, b) => a + b.value, 0) / win.length;
  });
  let perWeek: number | undefined;
  if (pts.length >= 2) {
    const span = (+dateOf(pts[pts.length - 1].date) - +dateOf(pts[0].date)) / DAY;
    if (span >= 6) perWeek = ((avg[avg.length - 1] - avg[0]) / span) * 7;
  }
  return { pts, avg, perWeek };
}

/** Percentage change from a to b (undefined when there's nothing to compare). */
export const pctChange = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : undefined);
