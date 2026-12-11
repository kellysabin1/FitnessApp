import { daysAgo, expect, lb, test } from './support/fixtures';

const hipThrusts = (title = 'Glutes & hamstrings', n = 3) => ({
  id: 'old',
  title,
  startedAt: daysAgo(n).toISOString(),
  finishedAt: new Date(+daysAgo(n) + 3600e3).toISOString(),
  exercises: [
    {
      id: 'e1',
      name: 'Hip Thrust',
      category: 'strength',
      kind: 'weighted',
      sets: [
        { weightKg: lb(135), reps: 8, done: true },
        { weightKg: lb(135), reps: 8, done: true },
      ],
    },
  ],
});

test('repeating a workout shows last time and marks sets that beat it', async ({ page, seed }) => {
  await seed({ workouts: [hipThrusts()] }, '/train');
  await page.getByText('Glutes & hamstrings').first().click();
  await expect(page.getByText(/^Last time/).first()).toBeVisible();
  await expect(page.getByText('135×8', { exact: true }).first()).toBeVisible(); // LAST column
  const inputs = page.locator('input[inputmode="decimal"]');
  await inputs.nth(0).fill('145'); // set 1: 145×8 beats 135×8
  await inputs.nth(3).fill('7'); // set 2: 135×7 doesn't
  await page.getByLabel('Mark set done').nth(0).click();
  await page.getByLabel('Mark set done').nth(0).click();
  await expect(page.getByText('1↑', { exact: true })).toHaveCount(1);
  await expect(page.getByText('2↑', { exact: true })).toHaveCount(0);
  await expect(page.getByText('▲ +10 lb vs last time')).toBeVisible();
  await expect(page.getByText('45 lb bar + 45 lb plate each side')).toBeVisible(); // set 2 is next: 135 lb
});

test('ticking a set starts the optional rest timer; it can be turned off', async ({ page, seed, store }) => {
  await seed({ workouts: [hipThrusts()] }, '/train');
  await page.getByText('Glutes & hamstrings').first().click();
  await expect(page.getByText('⏱ Rest 2:00 · On').first()).toBeVisible();
  await page.getByLabel('Mark set done').nth(0).click();
  await expect(page.getByText('Next: Hip Thrust set 2', { exact: false })).toBeVisible();
  await page.getByLabel('Skip rest').click();
  await expect(page.getByLabel('Skip rest')).toHaveCount(0);
  await page.getByLabel('Mark set done').nth(0).click();
  await page.getByText('Turn off').click();
  await expect.poll(async () => (await store()).restTimer.on).toBe(false);
  await expect(page.getByText('⏱ Rest · Off').first()).toBeVisible();
});

test('logging a past workout saves it at the chosen time and sorts it into history', async ({ page, seed, store }) => {
  await seed({ workouts: [hipThrusts('Older session', 3)] }, '/train');
  await page.getByText('Log a past workout').click();
  await expect(page.getByText('What did you do?')).toBeVisible();
  await page.getByText('A starter or template').click();
  await page.getByText('Glutes & hamstrings', { exact: true }).last().click();
  await page.getByText('Yesterday', { exact: true }).filter({ visible: true }).last().click();
  await page.getByText('Morning', { exact: true }).filter({ visible: true }).last().click();
  await page.getByText('Next: check off your sets').click();
  const inputs = page.locator('input[inputmode="decimal"]').filter({ visible: true });
  await inputs.nth(0).fill('155');
  await inputs.nth(1).fill('8');
  await page.getByText('Save workout').click();
  await expect.poll(async () => (await store()).workouts.length).toBe(2);
  const s = await store();
  expect(s.workouts.map((w: any) => w.title)).toEqual(['Glutes & hamstrings', 'Older session']);
  const w = s.workouts[0];
  expect(new Date(w.startedAt).getDate()).toBe(daysAgo(1).getDate());
  expect(w.exercises[0].sets[0]).toMatchObject({ reps: 8, done: true });
  expect(w.exercises[0].sets[0].weightKg).toBeCloseTo(lb(155), 3);
  await page.goto('/train');
  await expect(page.getByText('Yesterday morning')).toBeVisible();
});

test('exercise picker finds single-leg moves and saves custom exercises', async ({ page, seed, store }) => {
  await seed({ workouts: [hipThrusts()] }, '/train');
  await page.getByText('Glutes & hamstrings').first().click();
  await page.getByText('Add exercise').click();
  const search = page.getByPlaceholder('Search exercises or muscles');
  await search.fill('single-leg leg');
  await expect(page.getByText('Single-Leg Leg Press', { exact: true })).toBeVisible();
  await search.fill('Monster Walk');
  await page.getByText('Create “Monster Walk”').click();
  await page.getByText('Reps only').click();
  await page.getByText('Save to my exercises').click();
  await expect.poll(async () => (await store()).customExercises.map((e: any) => e.name)).toContain('Monster Walk');
});

test('a workout needs a completed set before it can be finished', async ({ page, seed, store }) => {
  await seed({}, '/train');
  await page.getByLabel('Start empty workout').click();
  await expect(page.getByText('Tick off at least one set to finish', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish workout' })).toBeDisabled();
  await page.getByText('Add exercise').click();
  await page.getByPlaceholder('Search exercises or muscles').fill('hip thrust');
  await page.getByText('Hip Thrust', { exact: true }).first().click();
  await page.getByLabel('Add 1 exercise').click();
  await page.getByLabel('Mark set done').filter({ visible: true }).first().click();
  await expect(page.getByText('Tick off at least one set to finish', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page.getByText('Workout done')).toBeVisible();
  await page.getByText('Strong', { exact: true }).click();
  await page.getByText('Save workout').click();
  await expect.poll(async () => (await store()).workouts[0]?.finishedAt).toBeTruthy();
  const saved = (await store()).workouts[0];
  expect(saved.mood).toBe(4);
  expect(saved.shareWithFriends).toBe(false);
});

test('leaving a past workout without any sets discards it', async ({ page, seed, store }) => {
  await seed({ workouts: [hipThrusts('Older session', 3)] }, '/train');
  await page.getByText('Log a past workout').click();
  await page.getByText('Next: check off your sets').click();
  await expect(page.getByText('leaving without one discards this workout', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save workout' })).toBeDisabled();
  await page.goBack();
  await expect.poll(async () => (await store()).workouts.map((w: any) => w.title)).toEqual(['Older session']);
});

test('only one workout in progress: starting another drops an empty one', async ({ page, seed, store }) => {
  const empty = { id: 'e0', title: 'Abandoned', startedAt: new Date().toISOString(), exercises: [] };
  await seed({ workouts: [empty] }, '/train');
  await page.getByLabel('Start empty workout').click();
  await expect(page.getByText('Tick off at least one set to finish', { exact: false })).toBeVisible();
  const ws = (await store()).workouts;
  expect(ws).toHaveLength(1);
  expect(ws[0].id).not.toBe('e0');
});

test('set types: tapping a set number cycles warm-up → drop → to failure → working', async ({ page, seed, store }) => {
  await seed({ workouts: [hipThrusts()] }, '/train');
  await page.getByText('Glutes & hamstrings').first().click();
  const num = page.getByLabel('Working set. Tap to mark as warm-up').first();
  await num.click();
  await expect(page.getByText('W', { exact: true })).toBeVisible();
  await page.getByLabel('Warm-up set. Tap to make it a drop set').click();
  await expect(page.getByText('D', { exact: true })).toBeVisible();
  await page.getByLabel('Drop set. Tap to mark as to failure').click();
  await expect(page.getByText('1F', { exact: true })).toBeVisible();
  await expect.poll(async () => (await store()).workouts[0].exercises[0].sets[0]).toMatchObject({ type: 'failure', warmup: false });
  await page.getByLabel('Set to failure. Tap to make it a working set').click();
  await expect.poll(async () => (await store()).workouts[0].exercises[0].sets[0].type).toBeUndefined();
});

test('supersets: link two exercises, then unlink them', async ({ page, seed, store }) => {
  const w = {
    id: 'live',
    title: 'Upper',
    startedAt: new Date().toISOString(),
    exercises: [
      { id: 'a', name: 'Bicep Curl', category: 'strength', kind: 'weighted', sets: [{ reps: 10, done: false }] },
      { id: 'b', name: 'Tricep Rope Pushdown', category: 'strength', kind: 'weighted', sets: [{ reps: 10, done: false }] },
    ],
  };
  await seed({ workouts: [w] }, '/workout/live');
  await page.getByText('⛓ Superset with next exercise').click();
  await expect(page.getByText('Superset A', { exact: true })).toHaveCount(2);
  const ex = (await store()).workouts[0].exercises;
  expect(ex[0].supersetId).toBeTruthy();
  expect(ex[1].supersetId).toBe(ex[0].supersetId);
  await page.getByText('⛓ Unlink from next exercise').click();
  await expect(page.getByText('Superset A', { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await store()).workouts[0].exercises.every((e: any) => !e.supersetId)).toBe(true);
});
