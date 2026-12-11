import { workoutDurationMin } from './stats';
import { GOAL_LABEL, type Profile, type Workout } from './store';
import { type Needs, type Template } from './templates';

export interface Starter {
  template: Template;
  /** One short line on why it was picked, e.g. "Fits your build lower body goal". */
  reason: string;
  /** Typical length in minutes: from your own past sessions of it, otherwise an estimate. */
  minutes: number;
}

/** What the free-text equipment answer allows: "Full gym" → gym, "home dumbbells" → dumbbells, "none" → none. */
export function equipmentLevel(equipment: string): Needs {
  const e = equipment.toLowerCase();
  if (!e.trim() || /gym|machine|cable/.test(e)) return 'gym';
  if (/dumbbell|kettlebell|barbell|bench|weights?\b/.test(e)) return 'dumbbells';
  return 'none';
}

const RANK: Record<Needs, number> = { none: 0, dumbbells: 1, gym: 2 };

function estimateMinutes(t: Template) {
  if (t.focus === 'cardio') return 35;
  const per = t.focus === 'mat' || t.focus === 'mobility' ? 4 : 8; // ~3 sets with rest for lifts
  return Math.max(15, Math.round((t.exercises.length * per) / 5) * 5);
}

/** Typical length: median of your past sessions with this title, or an estimate from its exercises. */
export function starterMinutes(t: Template, workouts: Workout[]) {
  const past = workouts
    .filter((w) => w.finishedAt && w.title === t.title)
    .map(workoutDurationMin)
    .sort((a, b) => a - b);
  if (past.length) return Math.max(5, Math.round(past[Math.floor(past.length / 2)] / 5) * 5);
  return estimateMinutes(t);
}

/**
 * Ranks the quick-start templates for this person: their goals first, then what their equipment allows,
 * their experience and gender, with a nudge away from what they did in the last two days.
 */
export function pickStarters(templates: Template[], profile: Profile, workouts: Workout[], now = new Date()): Starter[] {
  const have = RANK[equipmentLevel(profile.equipment)];
  const recent = new Set(workouts.filter((w) => w.finishedAt && +now - +new Date(w.startedAt) < 2 * 86400000).map((w) => w.title));
  const scored = templates.map((t, i) => {
    const goals = (t.goals ?? []).filter((g) => profile.goals.includes(g));
    const fits = RANK[t.needs ?? 'none'] <= have;
    let score = goals.length * 3;
    if (!fits) score -= 10;
    if (profile.experience === 'beginner' && (t.focus === 'mat' || t.focus === 'mobility')) score += 1;
    if (profile.sex === 'female' && t.focus === 'lower') score += 1;
    if (profile.sex === 'male' && t.focus === 'upper') score += 1;
    if (recent.has(t.title)) score -= 2;
    const reason = goals.length
      ? `Fits your ${GOAL_LABEL[goals[0]].toLowerCase()} goal`
      : !fits
        ? 'Needs gym equipment'
        : recent.has(t.title)
          ? 'You did this recently'
          : profile.experience === 'beginner' && (t.focus === 'mat' || t.focus === 'mobility')
            ? 'A good place to start'
            : t.needs === 'none'
              ? 'No equipment needed'
              : 'Works with your equipment';
    return { template: t, reason, minutes: starterMinutes(t, workouts), score, i };
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).map(({ template, reason, minutes }) => ({ template, reason, minutes }));
}

/** Typical length of a planned workout: your past sessions with this title, else ~8 min per exercise. */
export function plannedMinutes(title: string, exercises: number, workouts: Workout[]) {
  const past = workouts
    .filter((w) => w.finishedAt && w.title === title)
    .map(workoutDurationMin)
    .sort((a, b) => a - b);
  if (past.length) return Math.max(5, Math.round(past[Math.floor(past.length / 2)] / 5) * 5);
  return Math.max(15, Math.round((exercises * 8) / 5) * 5);
}
