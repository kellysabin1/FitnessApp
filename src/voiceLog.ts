// Voice logging: "I just did a set of squats, 5 reps at 60 lbs" → the set lands in your workout.
// Uses the workout in progress, or starts one. Understood on the phone (src/voiceParse.ts); only if that
// fails and the AI coach is allowed, the sentence alone is sent to the coach server to interpret.
import { serverPost } from './api';
import { hasConsent } from './consent';
import { allExercises, findExercise } from './exercises';
import { type SetEntry, uid, useStore, type Workout } from './store';
import { lbToKg } from './units';
import { matchExercise, type ParsedLog, parseLog } from './voiceParse';

export interface VoiceLogResult {
  workoutId: string;
  startedWorkout: boolean;
  exercise: string;
  summary: string;
  undo: () => void;
}

interface AiParsed {
  understood: boolean;
  exercise: string | null;
  sets: number;
  reps: number | null;
  weight: number | null;
  weightUnit: 'lb' | 'kg' | null;
  seconds: number | null;
  distance: number | null;
  distanceUnit: 'mi' | 'km' | null;
  warmup: boolean;
}

const MI_KM = 1.609344;
/** A workout "in progress" that started longer ago than this was forgotten — voice starts a fresh one. */
const STALE_MS = 6 * 3600e3;
const liveWorkout = (ws: Workout[]) => ws.find((w) => !w.finishedAt && Date.now() - +new Date(w.startedAt) < STALE_MS);

function names(active?: Workout) {
  const st = useStore.getState();
  const history: string[] = [];
  for (const w of st.workouts) for (const e of w.exercises) if (!history.includes(e.name)) history.push(e.name);
  return {
    inWorkout: active?.exercises.map((e) => e.name) ?? [],
    history: history.slice(0, 60),
    library: allExercises().map((e) => e.name),
  };
}

/** Turn a sentence into a set to log, or explain what was missing. */
export async function understand(text: string): Promise<{ parsed: ParsedLog; exercise: string } | { error: string }> {
  const st = useStore.getState();
  const unit = st.units === 'us' ? 'lb' : 'kg';
  const active = liveWorkout(st.workouts);
  const local = parseLog(text, unit);
  const match = local ? matchExercise(local.exercise, names(active)) : null;
  if (local && match) return { parsed: local, exercise: match };

  if (hasConsent('ai_coach')) {
    try {
      const ai = await serverPost<AiParsed>('/coach/parse-log', { text, unit, library: names(active).library });
      if (ai.understood && ai.exercise && (ai.reps || ai.weight || ai.seconds || ai.distance)) {
        const exercise = matchExercise(ai.exercise, names(active)) ?? ai.exercise;
        return {
          exercise,
          parsed: {
            exercise: ai.exercise,
            sets: Math.max(1, Math.min(10, ai.sets || 1)),
            reps: ai.reps ?? undefined,
            weight: ai.weight != null ? { value: ai.weight, unit: ai.weightUnit ?? unit } : undefined,
            seconds: ai.seconds ?? undefined,
            distance: ai.distance != null ? { value: ai.distance, unit: ai.distanceUnit ?? (unit === 'lb' ? 'mi' : 'km') } : undefined,
            warmup: ai.warmup || undefined,
          },
        };
      }
    } catch {
      // fall through to the friendly message
    }
  }
  if (local && !match) return { error: `Couldn’t find an exercise called “${local.exercise}”. Try its full name, e.g. “goblet squats”.` };
  return { error: 'Didn’t catch the numbers — try “squats, 5 reps at 60 pounds”.' };
}

const fmtSet = (p: ParsedLog) =>
  [
    p.reps != null && p.weight
      ? `${p.reps} × ${p.weight.value} ${p.weight.unit}`
      : p.reps != null
        ? `${p.reps} reps`
        : p.weight
          ? `${p.weight.value} ${p.weight.unit}`
          : '',
    p.distance ? `${p.distance.value} ${p.distance.unit}` : '',
    p.seconds != null ? (p.seconds >= 60 ? `${Math.round((p.seconds / 60) * 10) / 10} min` : `${p.seconds} s`) : '',
  ]
    .filter(Boolean)
    .join(' · ');

/** Put the set(s) into the workout in progress (starting one if needed). Fills planned, unticked sets first. */
export function applyLog(parsed: ParsedLog, exerciseName: string): VoiceLogResult {
  const st = useStore.getState();
  const live = liveWorkout(st.workouts);
  const startedWorkout = !live;
  const workoutId = live?.id ?? st.startWorkout();
  // remember only what this log changes, so Undo leaves everything else (e.g. sets typed since) alone
  const exBefore = useStore
    .getState()
    .workouts.find((w) => w.id === workoutId)
    ?.exercises.find((e) => e.name.toLowerCase() === exerciseName.toLowerCase());
  let exId = exBefore?.id;

  const set: SetEntry = {
    reps: parsed.reps,
    weightKg: parsed.weight ? (parsed.weight.unit === 'lb' ? lbToKg(parsed.weight.value) : parsed.weight.value) : undefined,
    seconds: parsed.seconds,
    distanceKm: parsed.distance ? (parsed.distance.unit === 'mi' ? parsed.distance.value * MI_KM : parsed.distance.value) : undefined,
    warmup: parsed.warmup || undefined,
    done: true,
  };

  st.updateWorkout(workoutId, (w) => {
    const exercises = [...w.exercises];
    let i = exercises.findIndex((e) => e.name.toLowerCase() === exerciseName.toLowerCase());
    if (i < 0) {
      const def = findExercise(exerciseName) ?? {
        name: exerciseName,
        category: 'strength' as const,
        kind: 'weighted' as const,
        muscle: '',
      };
      exercises.push({ id: uid(), name: def.name, category: def.category, kind: def.kind, sets: [] });
      i = exercises.length - 1;
    }
    exId = exercises[i].id;
    const sets = [...exercises[i].sets];
    for (let n = 0; n < parsed.sets; n++) {
      const open = sets.findIndex((x) => !x.done && !!x.warmup === !!set.warmup);
      if (open >= 0) sets[open] = { ...sets[open], ...stripUndefined(set) };
      else sets.push({ ...set });
    }
    exercises[i] = { ...exercises[i], sets };
    return { ...w, exercises };
  });

  const n = parsed.sets;
  const summary = `${exerciseName} · ${n} ${parsed.warmup ? 'warm-up ' : ''}set${n === 1 ? '' : 's'}${fmtSet(parsed) ? ` · ${fmtSet(parsed)}` : ''}`;
  return {
    workoutId,
    startedWorkout,
    exercise: exerciseName,
    summary,
    undo: () => {
      const s = useStore.getState();
      const w = s.workouts.find((x) => x.id === workoutId);
      if (!w) return;
      // a workout this log started, still holding only this exercise → remove it entirely
      if (startedWorkout && w.exercises.every((e) => e.id === exId)) {
        useStore.setState({ workouts: s.workouts.filter((x) => x.id !== workoutId) });
        return;
      }
      s.updateWorkout(workoutId, (cur) => ({
        ...cur,
        exercises: exBefore ? cur.exercises.map((e) => (e.id === exId ? exBefore : e)) : cur.exercises.filter((e) => e.id !== exId),
      }));
    },
  };
}

const stripUndefined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
