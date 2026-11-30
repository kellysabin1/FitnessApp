// Six months of believable training, steps and weigh-ins for Progress-page tests and screenshots.
const lb = (x: number) => x * 0.45359237;
const LIFTS = [
  { name: 'Hip Thrust', start: 135, step: 5, sets: 4, reps: 8 },
  { name: 'Barbell Back Squat', start: 95, step: 5, sets: 4, reps: 6 },
  { name: 'Romanian Deadlift', start: 85, step: 5, sets: 3, reps: 10 },
  { name: 'Lat Pulldown', start: 70, step: 2.5, sets: 3, reps: 12 },
  { name: 'Overhead Press', start: 45, step: 2.5, sets: 3, reps: 8 },
  { name: 'Barbell Bench Press', start: 65, step: 2.5, sets: 3, reps: 8 },
];

export function sampleHistory(days = 180) {
  const workouts: any[] = [];
  const health: Record<string, any> = {};
  const body: any[] = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  for (let i = days; i >= 1; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = key(d);
    health[`manual:${k}`] = { date: k, steps: Math.round(6000 + rnd() * 6500 + (d.getDay() === 6 ? 2500 : 0)), source: 'manual' };
    if (i % 4 === 0)
      body.push({
        id: `b${i}`,
        date: k,
        weightKg: lb(152 - (days - i) * 0.03 + rnd() * 1.5),
        waistCm: i % 12 === 0 ? 74 - (days - i) * 0.01 : undefined,
      });
    const dow = d.getDay();
    if (![1, 3, 5, 6].includes(dow) || rnd() < 0.15) continue;
    const progress = Math.floor((days - i) / 14);
    const lifts = dow === 1 || dow === 5 ? LIFTS.slice(0, 3) : LIFTS.slice(3);
    d.setHours(dow === 6 ? 9 : 18, 0, 0, 0);
    workouts.push({
      id: `w${i}`,
      title: dow === 1 || dow === 5 ? 'Lower body' : 'Upper body',
      startedAt: d.toISOString(),
      finishedAt: new Date(+d + (45 + Math.round(rnd() * 25)) * 60000).toISOString(),
      mood: 3 + Math.round(rnd() * 2),
      exercises: lifts.map((l, j) => ({
        id: `e${i}-${j}`,
        name: l.name,
        category: 'strength',
        kind: 'weighted',
        supersetId: dow === 3 && j > 0 ? `ss${i}` : undefined,
        sets: [
          { reps: 10, weightKg: lb(l.start * 0.5), warmup: true, done: true },
          ...Array.from({ length: l.sets }).map((_, n) => ({
            reps: l.reps - (n === l.sets - 1 && rnd() < 0.5 ? 2 : 0),
            weightKg: lb(l.start + l.step * progress),
            type: n === l.sets - 1 && rnd() < 0.3 ? 'failure' : undefined,
            done: true,
          })),
          ...(rnd() < 0.2 ? [{ reps: 8, weightKg: lb((l.start + l.step * progress) * 0.7), type: 'drop', done: true }] : []),
        ],
      })),
    });
  }
  return { workouts: workouts.reverse(), health, body };
}
