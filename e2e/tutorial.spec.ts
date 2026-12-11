import { expect, test } from './support/fixtures';

test('new here: Today offers the walkthrough, which runs through to the end and is not offered again', async ({ page, seed, store }) => {
  await seed({}, '/');
  await expect(page.getByText('New here?')).toBeVisible();
  await page.getByText('Show me').click();
  await expect(page.getByLabel('1 of 4 · Tick every set')).toBeVisible();
  await expect(page.getByText('Only ticked sets count', { exact: false })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByLabel('4 of 4 · Friends & coach')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect.poll(async () => (await store()).tutorialSeen).toBe(true);
  await page.goto('/');
  await expect(page.getByText('New here?')).toHaveCount(0);
});

test('the walkthrough stays available from Profile', async ({ page, seed }) => {
  await seed({ tutorialSeen: true }, '/you');
  await page.getByText('How rep. works').first().click();
  await expect(page.getByLabel('1 of 4 · Tick every set')).toBeVisible();
});

test('gender can be changed on its own in Your set-up', async ({ page, seed, store }) => {
  await seed({ tutorialSeen: true }, '/you');
  await page.getByLabel('See & edit your set-up').click();
  await page.getByRole('button', { name: /^Gender: / }).click();
  await expect(page.getByText('Female', { exact: true })).toBeVisible();
  await page.getByText('Male', { exact: true }).click();
  await expect.poll(async () => (await store()).profile.sex).toBe('male');
  // only two choices, and it stays optional: tapping the selected one clears it
  await page.getByText('Male', { exact: true }).click();
  await expect.poll(async () => (await store()).profile.sex).toBeUndefined();
});

test('Your set-up shows every answer and edits one at a time', async ({ page, seed, store }) => {
  await seed({ tutorialSeen: true }, '/setup');
  await expect(page.getByText('Training', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Days per week: / }).click();
  await page.getByText('5', { exact: true }).click();
  await expect.poll(async () => (await store()).profile.daysPerWeek).toBe(5);
  await page.getByText('Done', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Days per week: 5' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit goals' }).click();
  await page.getByText('Lose fat', { exact: true }).click();
  await expect.poll(async () => (await store()).profile.goals).toContain('lose_fat');
  await page.getByText('Start the full set-up over').click();
  await expect.poll(async () => (await store()).onboarded).toBe(false);
});
