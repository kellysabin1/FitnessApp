// The sentence parser on its own (no browser needed).
import { expect, test } from '@playwright/test';

import { matchExercise, parseLog } from '../src/voiceParse';

const library = [
  'Hip Thrust',
  'Barbell Back Squat',
  'Goblet Squat',
  'Romanian Deadlift',
  'Conventional Deadlift',
  'Leg Press',
  'Lat Pulldown',
  'Barbell Bench Press',
  'Dumbbell Bench Press',
  'Overhead Press',
  'Lateral Raise',
  'Bicep Curl',
  'Pull-Up',
  'Push-Up',
  'Plank',
  'Run',
  'Single-Leg Leg Press',
];
const names = { inWorkout: [] as string[], history: [] as string[], library };

const cases: [string, string, Partial<ReturnType<typeof parseLog> & object>][] = [
  ['I just did a set of squats. 5 reps of 60 lbs.', 'Barbell Back Squat', { sets: 1, reps: 5, weight: { value: 60, unit: 'lb' } }],
  ['I just did a set of squats, five reps at sixty pounds', 'Barbell Back Squat', { sets: 1, reps: 5, weight: { value: 60, unit: 'lb' } }],
  ['3 sets of 10 bench at 135', 'Barbell Bench Press', { sets: 3, reps: 10, weight: { value: 135, unit: 'lb' } }],
  ['hip thrusts 8 reps 185 pounds', 'Hip Thrust', { reps: 8, weight: { value: 185, unit: 'lb' } }],
  ['did 12 goblet squats with 35 lb', 'Goblet Squat', { reps: 12, weight: { value: 35, unit: 'lb' } }],
  ['two more sets of lateral raises 12 reps 15 pounds', 'Lateral Raise', { sets: 2, reps: 12 }],
  ['plank for 60 seconds', 'Plank', { seconds: 60 }],
  ['ran 3 miles in 28 minutes', 'Run', { seconds: 1680, distance: { value: 3, unit: 'mi' } }],
  ['warm up set of bench 10 reps at 45', 'Barbell Bench Press', { warmup: true, reps: 10 }],
  ['pull ups 8 reps', 'Pull-Up', { reps: 8 }],
  ['leg press 4 x 10 at 200', 'Leg Press', { sets: 4, reps: 10, weight: { value: 200, unit: 'lb' } }],
  ['romanian deadlift 8 reps one hundred thirty five pounds', 'Romanian Deadlift', { reps: 8, weight: { value: 135, unit: 'lb' } }],
  ['single leg leg press 10 reps 90 lbs', 'Single-Leg Leg Press', { reps: 10 }],
  ['deadlift 5 reps 60 kg', 'Conventional Deadlift', { weight: { value: 60, unit: 'kg' } }],
];

for (const [said, exercise, expected] of cases) {
  test(`understands: ${said}`, () => {
    const p = parseLog(said, 'lb');
    expect(p).not.toBeNull();
    expect(matchExercise(p!.exercise, names)).toBe(exercise);
    expect(p).toMatchObject(expected);
  });
}

test('prefers an exercise already in the workout', () => {
  expect(matchExercise('squats', { ...names, inWorkout: ['Goblet Squat'] })).toBe('Goblet Squat');
});

test('a bare number after "at" uses the default unit', () => {
  expect(parseLog('bench 8 reps at 60', 'kg')?.weight).toEqual({ value: 60, unit: 'kg' });
});

test('says nothing useful → null', () => {
  expect(parseLog('I did squats')).toBeNull();
  expect(parseLog('hello there')).toBeNull();
});
