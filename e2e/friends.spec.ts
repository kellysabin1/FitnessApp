import { expect, mockState, test } from './support/fixtures';

test('Friends: activity shows only shared workouts, with a heart to like them', async ({ page, seed }) => {
  await seed({ tutorialSeen: true }, '/friends');
  await expect(page.getByText('Bring your people')).toBeVisible();
  await expect(page.getByText('Leg day · 14 sets', { exact: false })).toBeVisible();
  await expect(page.getByText('Cheer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Like Leg day' }).click();
  await expect(page.getByRole('button', { name: 'Unlike Leg day' })).toBeVisible();
  await expect.poll(async () => (await mockState()).friendPosts[0].friend_likes.length).toBe(1);
});

test('a finished workout reaches friends only when "Share with friends" is switched on', async ({ page, seed, store }) => {
  await seed({ tutorialSeen: true }, '/train');
  await page.getByLabel('Start empty workout').click();
  await page.getByText('Add exercise').click();
  await page.getByPlaceholder('Search exercises or muscles').fill('hip thrust');
  await page.getByText('Hip Thrust', { exact: true }).first().click();
  await page.getByLabel('Add 1 exercise').click();
  await page.locator('input[inputmode="decimal"]').filter({ visible: true }).nth(0).fill('135');
  await page.getByLabel('Mark set done').filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByLabel('Share with friends').click();
  await page.getByText('Save workout').click();
  await expect.poll(async () => (await store()).workouts[0]?.shareWithFriends).toBe(true);
  await expect.poll(async () => (await mockState()).friendPosts.some((p: any) => p.user_id === 'uA')).toBe(true);
  const mine = (await mockState()).friendPosts.find((p: any) => p.user_id === 'uA');
  expect(Object.keys(mine.payload).sort()).toEqual(['duration_min', 'exercises', 'logged', 'sets', 'title']);
  expect(JSON.stringify(mine.payload)).not.toContain('135');
});
