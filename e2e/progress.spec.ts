import { expect, test } from './support/fixtures';
import { sampleHistory } from './support/sample-history';

test('Progress page: comparisons, consistency, strength, mix, rhythm, steps, body and all-time numbers', async ({ page, seed }) => {
  const h = sampleHistory();
  await seed(
    {
      ...h,
      tutorialSeen: true,
      profile: {
        name: 'Kelly',
        goals: ['build_strength'],
        experience: 'intermediate',
        daysPerWeek: 4,
        stepGoal: 9000,
        equipment: '',
        notes: '',
        goalWeightKg: 64,
      },
    },
    '/progress',
  );
  // the summary first: goals, four tiles, consistency
  await expect(page.getByText('Your goals')).toBeVisible();
  await expect(page.getByText(/^\d+ of 4 workouts$/)).toBeVisible();
  await expect(page.getByText('Steps a day', { exact: true }).first()).toBeVisible();
  // weight can be hidden from the summary
  await page.getByRole('button', { name: 'Hide' }).click();
  await expect(page.getByText('You chose to hide it')).toBeVisible();
  await page.getByRole('button', { name: 'Show weight' }).click();
  await page.getByRole('button', { name: 'See all charts' }).click();
  for (const t of ['At a glance', 'Consistency', 'Training load', 'Strength', 'Training mix', 'Your rhythm', 'Steps', 'Body', 'All time']) {
    await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByText('Training calendar')).toBeVisible();
  await expect(page.getByText(/Estimated 1-rep max · /)).toBeVisible();
  await expect(page.getByText('Rep ranges')).toBeVisible();
  await expect(page.getByText(/You feel best training in the/)).toBeVisible();
  // tap a bar to read it
  await page
    .getByLabel(/^Week of .* · \d+ workouts?$/)
    .first()
    .click();
  await expect(page.getByText(/^Week of .* · \d+ workouts?$/).first()).toBeVisible();
  // switch a chart to its numbers
  await page.getByLabel('Show Workouts per week as numbers').click();
  await expect(page.getByText(/^Week of /).first()).toBeVisible();
  // pick another lift
  await page.getByText('Lat Pulldown', { exact: true }).first().click();
  await expect(page.getByText('Estimated 1-rep max · Lat Pulldown')).toBeVisible();
  if (process.env.SHOT) {
    // screenshots for review only: a tall window so the whole scrolling page renders
    await page.setViewportSize({ width: 393, height: 9000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: process.env.SHOT, fullPage: true });
  }
});

test('Progress page with no workouts yet explains how it fills in', async ({ page, seed }) => {
  await seed({ tutorialSeen: true }, '/progress');
  await expect(page.getByText('Your charts fill in as you log')).toBeVisible();
});

test('Quick log: weight starts at the last weigh-in, nudges by 0.2 and saves', async ({ page, seed, store }) => {
  const kg = (lb: number) => lb * 0.45359237;
  await seed(
    {
      tutorialSeen: true,
      body: [{ id: 'b1', date: '2030-01-01', weightKg: kg(141.6) }],
      profile: {
        name: 'K',
        goals: [],
        experience: 'beginner',
        daysPerWeek: 4,
        stepGoal: 8000,
        equipment: '',
        notes: '',
        goalWeightKg: kg(138),
      },
    },
    '/log-body',
  );
  await expect(page.getByLabel('Weight in lb')).not.toHaveValue(''); // starts at the last weigh-in
  await page.getByLabel('Weight in lb').fill('141.6');
  await expect(page.getByText('3.6 lb to your goal')).toBeVisible();
  await page.getByRole('button', { name: '−0.2' }).click();
  await expect(page.getByLabel('Weight in lb')).toHaveValue('141.4');
  await page.getByRole('button', { name: 'Save weight' }).click();
  await expect.poll(async () => (await store()).body.some((b: any) => Math.abs(b.weightKg - kg(141.4)) < 0.01)).toBe(true);
  await page.goto('/log-steps');
  await expect(page.getByRole('button', { name: 'Save steps' })).toBeVisible();
});
