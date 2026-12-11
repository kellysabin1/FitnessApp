import { daysAgo, expect, lb, mockState, PROFILE, test } from './support/fixtures';

const logged = {
  id: 'old',
  title: 'Glutes',
  startedAt: daysAgo(3).toISOString(),
  finishedAt: new Date(+daysAgo(3) + 3600e3).toISOString(),
  exercises: [
    {
      id: 'e1',
      name: 'Hip Thrust',
      category: 'strength',
      kind: 'weighted',
      sets: [
        { warmup: true, weightKg: lb(95), reps: 10, done: true },
        { weightKg: lb(135), reps: 8, done: true },
      ],
    },
  ],
};

test('ready-made split: saved as active, Up next rolls forward after finishing', async ({ page, seed, store }) => {
  await seed(
    {
      profile: {
        name: 'Kelly',
        goals: ['build_strength'],
        experience: 'intermediate',
        daysPerWeek: 4,
        stepGoal: 8000,
        equipment: '',
        notes: '',
      },
    },
    '/train',
  );
  await page.getByText('+ New split').click();
  // Train has its own "Picked for you" list with the same reason line: wait until only the new-split one is showing
  await expect(page.getByText('Build your own').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Picked for you').filter({ visible: true })).toHaveCount(1);
  const pick = page.getByText('Fits your get stronger goal').filter({ visible: true }).first();
  await expect(pick).toBeVisible();
  await pick.click();
  await page.getByText('Use this split', { exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByText('Active split', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Up next · 1 of/)).toBeVisible();
  let s = await store();
  expect(s.splits).toHaveLength(1);
  expect(s.activeSplitId).toBe(s.splits[0].id);
  const [first, second] = s.splits[0].workouts.map((w: any) => w.title);

  await page.goto('/train');
  await expect(page.getByText(first, { exact: true }).first()).toBeVisible();
  await page.getByText('Start', { exact: true }).first().click();
  await expect(page).toHaveURL(/\/workout\//);
  s = await store();
  const w = s.workouts.find((x: any) => !x.finishedAt);
  expect(w).toMatchObject({ splitId: s.splits[0].id, title: first });
  expect(w.exercises).toHaveLength(s.splits[0].workouts[0].exercises.length);

  await page.evaluate(() => {
    const o = JSON.parse(localStorage.getItem('rep-store-v1')!);
    const w = o.state.workouts.find((x: any) => !x.finishedAt);
    w.finishedAt = new Date().toISOString();
    localStorage.setItem('rep-store-v1', JSON.stringify(o));
  });
  await page.goto('/');
  await expect(page.getByText(second, { exact: true }).first()).toBeVisible();
  // the split tag travels with the workout to the account
  await expect
    .poll(async () => Object.values((await mockState()).workouts.uA ?? {}).some((r: any) => r.split_id === s.splits[0].id))
    .toBe(true);
});

test('after a reinstall, untagged workouts still put Up next in the right place', async ({ page, seed }) => {
  const now = Date.now();
  const at = (d: number) => new Date(now - d * 86400e3).toISOString();
  const split = {
    id: 'sp1',
    name: 'Upper/lower',
    source: 'template',
    createdAt: at(10),
    updatedAt: at(10),
    workouts: [
      { id: 'a', title: 'Lower A', exercises: [{ name: 'Back Squat', sets: 3, reps: '8' }] },
      { id: 'b', title: 'Upper A', exercises: [{ name: 'Bench Press', sets: 3, reps: '8' }] },
      { id: 'c', title: 'Lower B', exercises: [{ name: 'Hip Thrust', sets: 3, reps: '10' }] },
    ],
  };
  const w = (id: string, title: string, d: number) => ({ id, title, startedAt: at(d), finishedAt: at(d - 0.04), exercises: [] });
  await seed(
    { splits: [split], activeSplitId: 'sp1', workouts: [w('w2', 'Upper A', 2), w('w1', 'Lower A', 4), w('w0', 'Upper A', 20)] },
    '/train',
  );
  await expect(page.getByText('Lower B', { exact: true })).toBeVisible();
});

test('build your own split with a workout', async ({ page, seed, store }) => {
  await seed({}, '/split-new');
  await page.getByText('Build your own', { exact: true }).click();
  await page.getByPlaceholder('e.g. My 5-day split').fill('My Mon/Thu');
  await page.getByText('Create split').click();
  await page.getByText('Add a workout').click();
  await page.getByPlaceholder('e.g. Lower A').fill('Legs');
  await page.getByPlaceholder('Add an exercise (search)').fill('romanian');
  await page
    .getByText(/^Romanian Deadlift$/)
    .first()
    .click();
  await page.getByText('Save workout').click();
  await expect
    .poll(async () => (await store()).splits.find((x: any) => x.name === 'My Mon/Thu')?.workouts[0]?.exercises[0]?.name)
    .toBe('Romanian Deadlift');
});

test('lift target: start filled from the log, stored in kg, on track at baseline', async ({ page, seed, store }) => {
  await seed({ workouts: [logged] }, '/target-new');
  await page.getByText('Lift', { exact: true }).click();
  await page.getByPlaceholder('Search, e.g. hip thrust').fill('hip thr');
  await page.getByText('Hip Thrust', { exact: true }).first().click();
  await expect(page.locator('input').nth(1)).toHaveValue('135');
  await page.getByPlaceholder('—').last().fill('155');
  await page.getByText('8 weeks', { exact: true }).click();
  await page.getByText('Create target').click();
  await page.getByRole('button', { name: 'Allow the AI coach' }).click();
  await expect(page.getByText('Build my plan')).toBeVisible();
  await expect(page.getByText('On track')).toBeVisible();
  const t = (await store()).targets[0];
  expect(t.kind).toBe('lift');
  expect(t.startValue).toBeCloseTo(lb(135), 3);
  expect(t.targetValue).toBeCloseTo(lb(155), 3);
});

test('custom target: check-in moves progress; editing keeps history and retitles', async ({ page, seed, store }) => {
  await seed({}, '/target-new');
  await page.getByText('Something else', { exact: true }).click();
  await page.getByPlaceholder('e.g. pull-ups, minutes plank').fill('pull-ups');
  const nums = page.locator('input[inputmode="decimal"]').filter({ visible: true });
  await nums.nth(0).fill('2');
  await nums.nth(1).fill('8');
  await page.getByText('Create target').click();
  await expect(page.getByText('Save check-in')).toBeVisible();
  await page.getByPlaceholder('—').filter({ visible: true }).last().fill('4');
  await page.getByText('Save check-in').click();
  await expect(page.getByText('33% of the way')).toBeVisible();
  let t = (await store()).targets[0];
  expect(t.title).toBe('8 pull-ups');
  await page.goto('/target-new?id=' + t.id);
  await expect(page.getByText('Save changes')).toBeVisible();
  await page.locator('input[inputmode="decimal"]').filter({ visible: true }).nth(1).fill('10');
  await page.getByText('Save changes').click();
  await expect.poll(async () => (await store()).targets[0].targetValue).toBe(10);
  t = (await store()).targets[0];
  expect(t.history).toHaveLength(1);
  expect(t.title).toBe('10 pull-ups');
  await page.goto('/progress');
  await expect(page.getByText('10 pull-ups', { exact: true }).filter({ visible: true })).toBeVisible();
});

test('AI split: asks to allow the coach before showing the form, then keeps you on the page', async ({ page, seed, store }) => {
  await seed({}, '/split-new'); // this account hasn't allowed the AI coach yet
  await expect(page.getByText('Based on your set-up', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Build my split' }).click();
  await expect(page.getByText('First, allow the AI coach')).toBeVisible();
  // nothing to type into yet — so nothing can be lost
  await expect(page.getByLabel('Anything specific? (optional)', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Pick a ready-made split')).toBeVisible();
  await page.getByRole('button', { name: 'Allow the AI coach' }).click();
  const box = page.getByLabel('Anything specific? (optional)', { exact: true });
  await expect(box).toBeVisible();
  await box.fill('45 minutes max');
  await expect(box).toHaveValue('45 minutes max');
  expect((await store()).consents.ai_coach?.granted).toBe(true);
});

test('target plan: the coach button waits for the coach to be allowed', async ({ page, seed }) => {
  await seed({ workouts: [logged] }, '/target-new');
  await page.getByText('Lift', { exact: true }).click();
  await page.getByPlaceholder('Search, e.g. hip thrust').fill('hip thr');
  await page.getByText('Hip Thrust', { exact: true }).first().click();
  await page.getByPlaceholder('—').last().fill('155');
  await page.getByText('8 weeks', { exact: true }).click();
  await page.getByText('Create target').click();
  await expect(page.getByText('First, allow the AI coach')).toBeVisible();
  await expect(page.getByText('Build my plan')).toHaveCount(0);
  await page.getByRole('button', { name: 'Allow the AI coach' }).click();
  await expect(page.getByText('Build my plan')).toBeVisible();
});

test('Train picks starters for your goals and equipment, with a reason and a length', async ({ page, seed }) => {
  await seed({ profile: { ...PROFILE, sex: 'female', goals: ['grow_glutes'], equipment: 'Full gym' } }, '/train');
  const first = page.getByRole('button', { name: /^Start (?!empty)/ }).first();
  await expect(first).toHaveAccessibleName('Start Glutes & hamstrings');
  await expect(page.getByText('Fits your build lower body goal').first()).toBeVisible();
  await expect(page.getByText('40 min').first()).toBeVisible();

  // no equipment at home: gym-only workouts drop down and mat work comes first
  await seed({ profile: { ...PROFILE, goals: [], equipment: 'none, just a mat' } }, '/train');
  await expect(page.getByRole('button', { name: /^Start (?!empty)/ }).first()).toHaveAccessibleName('Start Mat Pilates');
  await expect(page.getByText('No equipment needed').first()).toBeVisible();
});
