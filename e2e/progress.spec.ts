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
