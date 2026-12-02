import { expect, test } from './support/fixtures';

test('new here: Today offers the walkthrough, which runs through to the end and is not offered again', async ({ page, seed, store }) => {
  await seed({}, '/');
  await expect(page.getByText('New here?')).toBeVisible();
  await page.getByText('Show me').click();
  await expect(page.getByText('1 of 6 · Log a workout')).toBeVisible();
  await expect(page.getByText('Only ticked sets count', { exact: false })).toBeVisible();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('6 of 6 · Coach & reminders')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect.poll(async () => (await store()).tutorialSeen).toBe(true);
  await page.goto('/');
  await expect(page.getByText('New here?')).toHaveCount(0);
});

test('the walkthrough stays available from You', async ({ page, seed }) => {
  await seed({ tutorialSeen: true }, '/you');
  await page.getByText('How rep. works').first().click();
  await expect(page.getByText('1 of 6 · Log a workout')).toBeVisible();
});

test('gender can be set on the profile and reaches the coach', async ({ page, seed, store }) => {
  await seed({ tutorialSeen: true }, '/you');
  await expect(page.getByText('Female', { exact: true })).toBeVisible();
  await page.getByText('Male', { exact: true }).click();
  await expect.poll(async () => (await store()).profile.sex).toBe('male');
  // only two choices, and it stays optional: tapping the selected one clears it
  await page.getByText('Male', { exact: true }).click();
  await expect.poll(async () => (await store()).profile.sex).toBeUndefined();
});
