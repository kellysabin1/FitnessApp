import { expect, mockState, test } from './support/fixtures';

const mySplit = {
  id: 'sp1',
  name: 'Upper/lower',
  notes: 'private note about my knee',
  source: 'custom',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  workouts: [
    {
      id: 'a',
      title: 'Lower A',
      focus: 'squat',
      exercises: [
        { name: 'Back Squat', sets: 3, reps: '5' },
        { name: 'Hip Thrust', sets: 4, reps: '8-10' },
      ],
    },
    { id: 'b', title: 'Upper A', exercises: [{ name: 'Bench Press', sets: 3, reps: '8' }] },
  ],
};

test('share a split: get a code; only exercises and set counts leave the phone', async ({ page, seed, store }) => {
  await seed({ splits: [mySplit] }, '/split/sp1');
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'Get a share code' }).click();
  await expect(page.getByText('K7P2QD')).toBeVisible();
  expect((await store()).splits[0].shareCode).toBe('K7P2QD');

  const sent = (await mockState()).sharedSplits.K7P2QD.split;
  expect(sent.name).toBe('Upper/lower');
  expect(sent.workouts[0].exercises[0]).toEqual({ name: 'Back Squat', sets: 3 });
  const raw = JSON.stringify(sent);
  expect(raw).not.toContain('reps');
  expect(raw).not.toContain('knee');

  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByRole('button', { name: 'Get a share code' })).toBeVisible();
  expect((await store()).splits[0].shareCode).toBeUndefined();
  expect((await mockState()).sharedSplits.K7P2QD).toBeUndefined();
});

test('copy a friend’s split with its code: their exercises and sets, no weights or reps', async ({ page, seed, store }) => {
  await seed({}, '/train');
  await page.getByRole('button', { name: 'Have a friend’s code?' }).click();
  await page.getByLabel('Split code', { exact: true }).fill('frnd-42');
  await expect(page.getByLabel('Split code', { exact: true })).toHaveValue('FRND42');
  await page.getByRole('button', { name: 'Find split' }).click();
  await expect(page.getByText('From @friend')).toBeVisible();
  await expect(page.getByText('Glute builder')).toBeVisible();
  await page.getByRole('button', { name: 'Save & make active' }).click();
  await expect(page).toHaveURL(/\/split\//);
  await expect(page.getByText('From @friend')).toBeVisible();

  const s = await store();
  const sp = s.splits[0];
  expect(sp).toMatchObject({ name: 'Glute builder', source: 'shared', sharedBy: 'friend' });
  expect(s.activeSplitId).toBe(sp.id);
  expect(sp.workouts[0].exercises).toEqual([
    { name: 'Hip Thrust', sets: 4 },
    { name: 'Romanian Deadlift', sets: 3 },
  ]);
});

test('a wrong code says so', async ({ page, seed }) => {
  await seed({}, '/split-new?mode=code');
  await page.getByLabel('Split code', { exact: true }).fill('ZZZZZZ');
  await page.getByRole('button', { name: 'Find split' }).click();
  await expect(page.getByText(/No split with that code/)).toBeVisible();
});
