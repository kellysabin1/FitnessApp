// Understand a spoken (or typed) set, e.g. "I just did a set of squats, 5 reps at 60 lbs".
// Pure functions only (no app state), so they're easy to test and run instantly on the phone.

export interface ParsedLog {
  /** the words that name the exercise, e.g. "squats" */
  exercise: string;
  /** how many sets to log (default 1) */
  sets: number;
  reps?: number;
  weight?: { value: number; unit: 'lb' | 'kg' };
  seconds?: number;
  distance?: { value: number; unit: 'mi' | 'km' };
  warmup?: boolean;
}

const SMALL: Record<string, number> = {
  zero: 0,
  one: 1,
  a: 1,
  an: 1,
  single: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "one hundred thirty five" → "135", "twenty-five" → "25", "a set" stays words (handled separately). */
export function wordsToNumbers(text: string): string {
  const tokens = text.replace(/-/g, ' ').split(/\s+/);
  const out: string[] = [];
  let acc: number | null = null;
  const flush = () => {
    if (acc != null) out.push(String(acc));
    acc = null;
  };
  for (const raw of tokens) {
    const t = raw.toLowerCase().replace(/[.,!?]$/, '');
    const punct = raw.match(/[.,!?]$/)?.[0] ?? '';
    if (t in TENS) acc = (acc ?? 0) + TENS[t];
    else if (t in SMALL && t !== 'a' && t !== 'an' && t !== 'single') acc = (acc ?? 0) + SMALL[t];
    else if (t === 'hundred' && acc != null) acc *= 100;
    else if (t === 'hundred') acc = 100;
    else if (t === 'and' && acc != null && acc >= 100) continue;
    else {
      flush();
      out.push(raw);
      continue;
    }
    if (punct) flush();
  }
  flush();
  return out.join(' ');
}

const NUM = '(\\d+(?:\\.\\d+)?)';
const FILLER =
  /\b(i|i've|ive|i'm|im|just|did|do|done|finished|completed|log|logged|add|added|please|another|more|one|a|an|set|sets|of|with|at|for|on|the|my|then|and|rep|reps|repetitions|times|x|by|pounds?|lbs?|kgs?|kilos?|kilograms?|minutes?|mins?|seconds?|secs?|miles?|mi|km|kilometers?|kilometres?|meters?|metres?|each|side|per|weight|in|about|around|warm|up|warmup|warm-up|it|was|that|so|got|went|today|just now)\b/g;

/** Read a sentence about a set. Returns null if there's no exercise or no numbers to log. */
export function parseLog(input: string, defaultUnit: 'lb' | 'kg' = 'lb'): ParsedLog | null {
  // "one arm row" / "one-legged deadlift" name the exercise — they aren't a count
  const named = input.toLowerCase().replace(/\b(one|1)[\s-](arm|leg)(ed)?\b/g, 'single-$2');
  let t =
    ' ' +
    wordsToNumbers(named)
      .replace(/[’']/g, "'")
      .replace(/[,;!?]/g, ' ')
      .replace(/\.(?!\d)/g, ' ') +
    ' ';
  const take = (re: RegExp) => {
    const m = t.match(re);
    if (m) t = t.replace(m[0], ' ');
    return m;
  };
  const r: ParsedLog = { exercise: '', sets: 1 };

  if (/\bwarm[\s-]?up\b/.test(t)) r.warmup = true;

  // "3 sets of 10" / "3 x 10" / "3 by 10 at 135"
  let m = take(new RegExp(`\\b${NUM}\\s*sets?\\s*(?:of\\s*)?${NUM}\\b(?!\\s*(?:lbs?|pounds?|kgs?|kilos?))`));
  if (m) {
    r.sets = +m[1];
    r.reps = +m[2];
  }
  // "4 x 10 at 200" / "4 by 10 with 200" → sets × reps @ weight
  m = take(new RegExp(`\\b${NUM}\\s*(?:x|by)\\s*${NUM}\\s*(?:at|with|@)\\s*${NUM}\\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)?`));
  if (m) {
    r.sets = +m[1];
    r.reps = +m[2];
    r.weight = { value: +m[3], unit: m[4] ? (/^k/.test(m[4]) ? 'kg' : 'lb') : defaultUnit };
  }
  // weight: "60 lbs", "60 pounds", "27.5 kg"
  m = take(new RegExp(`${NUM}\\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)\\b`));
  if (m) r.weight = { value: +m[1], unit: /^k/.test(m[2]) ? 'kg' : 'lb' };
  // reps: "5 reps", "10 times"
  m = take(new RegExp(`\\b${NUM}\\s*(?:reps?|repetitions?|times)\\b`));
  if (m && r.reps == null) r.reps = +m[1];
  // "5 x 60", "5 by 60" (reps × weight)
  m = take(new RegExp(`\\b${NUM}\\s*(?:x|by)\\s*${NUM}\\b`));
  if (m) {
    if (r.reps == null) r.reps = +m[1];
    if (!r.weight) r.weight = { value: +m[2], unit: defaultUnit };
  }
  // time / distance (cardio, planks)
  m = take(new RegExp(`${NUM}\\s*(minutes?|mins?)\\b`));
  if (m) r.seconds = Math.round(+m[1] * 60);
  m = take(new RegExp(`${NUM}\\s*(seconds?|secs?)\\b`));
  if (m) r.seconds = (r.seconds ?? 0) + Math.round(+m[1]);
  m = take(new RegExp(`${NUM}\\s*(miles?|mi|km|k|kilometers?|kilometres?)\\b`));
  if (m) r.distance = { value: +m[1], unit: /^k/.test(m[2]) ? 'km' : 'mi' };
  // "2000 meters" (rowing, swimming) → km
  m = take(new RegExp(`${NUM}\\s*(m|meters?|metres?)\\b`));
  if (m && !r.distance) r.distance = { value: +m[1] / 1000, unit: 'km' };
  // "4 sets" on its own, "a set", "two more sets"
  m = take(new RegExp(`\\b${NUM}\\s*(?:more\\s*)?sets?\\b`));
  if (m) r.sets = +m[1];
  // a bare weight after at/with/@: "squats 5 reps at 60"
  m = take(new RegExp(`(?:\\bat|\\bwith|@)\\s*${NUM}\\b`));
  if (m && !r.weight) r.weight = { value: +m[1], unit: defaultUnit };
  // one leftover bare number with no weight yet: "5 squats" → reps
  m = take(new RegExp(`\\b${NUM}\\b`));
  if (m && r.reps == null && r.seconds == null) r.reps = +m[1];

  r.exercise = t
    .replace(FILLER, ' ')
    .replace(/\d+(\.\d+)?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  r.sets = Math.max(1, Math.min(10, Math.round(r.sets)));
  if (!r.exercise) return null;
  if (r.reps == null && !r.weight && r.seconds == null && !r.distance) return null;
  return r;
}

// ── matching the spoken name to an exercise ──

const ALIASES: Record<string, string> = {
  squat: 'Barbell Back Squat',
  'back squat': 'Barbell Back Squat',
  bench: 'Barbell Bench Press',
  'bench press': 'Barbell Bench Press',
  deadlift: 'Conventional Deadlift',
  rdl: 'Romanian Deadlift',
  'romanian deadlift': 'Romanian Deadlift',
  ohp: 'Overhead Press',
  'shoulder press': 'Overhead Press',
  'military press': 'Overhead Press',
  'pull up': 'Pull-Up',
  pullup: 'Pull-Up',
  'chin up': 'Pull-Up',
  'push up': 'Push-Up',
  pushup: 'Push-Up',
  'step up': 'Step-Up',
  curl: 'Bicep Curl',
  'bicep curl': 'Bicep Curl',
  'biceps curl': 'Bicep Curl',
  'lat pull down': 'Lat Pulldown',
  'lat pulldown': 'Lat Pulldown',
  pulldown: 'Lat Pulldown',
  row: 'Seated Cable Row',
  'cable row': 'Seated Cable Row',
  'dumbbell row': 'Single-Arm Dumbbell Row',
  lunge: 'Walking Lunge',
  lunges: 'Walking Lunge',
  'hip thrusts': 'Hip Thrust',
  'glute bridge': 'Glute Bridge',
  'leg curl': 'Lying Leg Curl',
  'calf raise': 'Standing Calf Raise',
  'tricep pushdown': 'Tricep Rope Pushdown',
  pushdown: 'Tricep Rope Pushdown',
  run: 'Run',
  ran: 'Run',
  running: 'Run',
  jog: 'Run',
  jogged: 'Run',
  jogging: 'Run',
  walk: 'Outdoor Walk',
  walked: 'Outdoor Walk',
  walking: 'Outdoor Walk',
  bike: 'Zone 2 Cycling',
  biked: 'Zone 2 Cycling',
  rode: 'Zone 2 Cycling',
  cycled: 'Zone 2 Cycling',
  cycling: 'Zone 2 Cycling',
  stairs: 'Stairmaster',
  stairmaster: 'Stairmaster',
  rower: 'Rowing',
  rowed: 'Rowing',
  rowing: 'Rowing',
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      w.length > 3 && w.endsWith('es') && !w.endsWith('ses') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w,
    )
    .join(' ');

/**
 * Pick the best exercise for the spoken words. Preference: something already in this workout, then
 * something you've done before, then the library. Returns null when nothing is a reasonable match.
 */
export function matchExercise(spoken: string, names: { inWorkout: string[]; history: string[]; library: string[] }): string | null {
  const q = norm(spoken);
  if (!q) return null;
  const qWords = q.split(' ');
  const all = [...new Set([...names.inWorkout, ...names.history, ...names.library])];
  const score = (name: string) => {
    const n = norm(name);
    const nWords = n.split(' ');
    let s = 0;
    if (n === q) s += 100;
    const hits = qWords.filter((w) => nWords.includes(w)).length;
    if (!hits) return 0;
    s += (hits / qWords.length) * 40; // how much of what was said is in the name
    s += (hits / nWords.length) * 20; // how much of the name was said
    if (names.inWorkout.includes(name)) s += 30;
    else if (names.history.includes(name)) s += 15;
    return s;
  };
  let best: string | null = null;
  let bestScore = 0;
  for (const name of all) {
    const sc = score(name);
    if (sc > bestScore) {
      best = name;
      bestScore = sc;
    }
  }
  // a common short name ("squats", "bench") maps to the usual lift unless something you actually do matches better
  const alias = ALIASES[q] ?? ALIASES[spoken.toLowerCase().trim()];
  if (alias && all.includes(alias)) {
    const aliasScore = score(alias) + 25;
    if (aliasScore >= bestScore) return alias;
  }
  return bestScore >= 25 ? best : null;
}
