import { expect, mockState, test } from './support/fixtures';

test('challenge setup: custom length, group plan rules and daily goals (max 6)', async ({ page, seed }) => {
  await seed({}, '/challenge-new');
  await page.getByPlaceholder('e.g. November lift club').fill('Booty bootcamp');
  await page.getByText('Custom', { exact: true }).click();
  await page.locator('input[inputmode="numeric"]').first().fill('200');
  await expect(page.getByText('Length should be between 1 and 120 days.')).toBeVisible();
  await page.locator('input[inputmode="numeric"]').first().fill('45');

  await page.getByText('Group plan', { exact: true }).click();
  await expect(page.getByText('Add at least one workout to the plan.')).toBeVisible();
  await page.getByText('Mat Pilates', { exact: true }).click();
  await expect(page.getByText('Add at least one workout to the plan.')).toHaveCount(0);
  await expect(page.getByText('Plan bonus', { exact: true })).toHaveCount(0);
  await page.getByText('Any workout', { exact: true }).click();
  await expect(page.getByText('Plan bonus', { exact: true })).toBeVisible();

  for (const t of ['Drink 3 L water', 'Stretch 10 min', 'Walk outside 20 min', '8 hours of sleep', 'No added sugar']) {
    await page.getByText(t, { exact: true }).click();
  }
  await page.getByPlaceholder('Write your own').fill('Journal 5 min');
  await page.getByText('Add', { exact: true }).click();
  await expect(page.getByText('That’s the max of 6')).toBeVisible();
  await expect(page.locator('text=/^• /')).toHaveCount(6);
});

test('challenge page: tick a daily task and see it in the points breakdown', async ({ page, seed }) => {
  await seed({}, '/challenge/c1');
  await expect(page.getByText('Lift together, keep it fun.')).toBeVisible();
  await page.getByLabel('Drink 3 L water').click();
  await expect(page.getByLabel('Drink 3 L water, done')).toHaveCount(1);
  await expect.poll(async () => (await mockState()).checks.map((c: any) => c.task_index)).toEqual([0]);
  await page
    .getByLabel(/points — show breakdown/)
    .first()
    .click();
  await expect(page.getByText('Daily tasks', { exact: true })).toBeVisible();
  await page.getByLabel('How scoring works').click();
  await expect(page.locator('text=/Each workout = 10 points/')).toBeVisible();
});

test('friends are invited, not added: the invite shows as pending on the challenge', async ({ page, seed }) => {
  await seed({}, '/challenge/c1');
  await page.getByText('+ Invite a friend').click();
  await expect(page.getByText('nothing of theirs is shared until they join', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  await expect(page.getByText('Invited', { exact: true })).toBeVisible();
  await expect(page.getByText('Invite sent to Bestie', { exact: false })).toBeVisible();
  expect((await mockState()).invites).toEqual([{ challenge_id: 'c1', user_id: 'uB' }]);
});

test('an invite waits on the Friends tab; joining records consent first', async ({ page, seed }) => {
  await seed({}, '/friends');
  await expect(page.getByText('Step it up')).toBeVisible();
  await expect(page.getByText('From Bestie')).toBeVisible();
  await expect(page.getByText('Joining shares your workouts and steps', { exact: false })).toBeVisible();
  await page.getByText('Join challenge').click();
  await expect.poll(async () => (await mockState()).accepted).toEqual(['c2']);
  const consent = (await mockState()).consents.find((c: any) => c.kind === 'challenge_sharing');
  expect(consent).toMatchObject({ user_id: 'uA', granted: true, context: 'invite:c2' });
});

test('declining an invite removes it', async ({ page, seed }) => {
  await seed({}, '/friends');
  await page.getByText('Decline', { exact: true }).click();
  await expect(page.getByText('Step it up')).toHaveCount(0);
  expect((await mockState()).accepted).toEqual([]);
});

test('a wrong invite code says so instead of opening a blank challenge', async ({ page, seed }) => {
  await seed({}, '/join');
  await page.locator('input').filter({ visible: true }).first().fill('ZZZZZZ');
  await page.getByText('Join challenge', { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByText('No challenge with that code', { exact: false })).toBeVisible();
});

test('built-in challenges fill in the form, and stay editable', async ({ page, seed }) => {
  await seed({}, '/challenge-new');
  await page.getByRole('button', { name: /^75-day discipline/ }).click();
  await expect(page.getByPlaceholder('e.g. November lift club')).toHaveValue('75-day discipline');
  await expect(page.locator('text=/^• /')).toHaveCount(5);
  await expect(page.getByText('• Drink a gallon (3.8 L) of water')).toBeVisible();
  await expect(page.getByText('How many days?')).toHaveCount(0); // 75 days is a preset length chip
  await page.getByRole('button', { name: /^30-day 10K steps/ }).click();
  await expect(page.getByPlaceholder('e.g. November lift club')).toHaveValue('30-day 10K steps');
  await expect(page.locator('text=/^• /')).toHaveCount(3);
  await expect(page.getByText('Daily step goal')).toBeVisible();
  await page.getByRole('button', { name: /^75-day balance/ }).click();
  await expect(page.locator('text=/^• /')).toHaveCount(4);
  await page.getByLabel('Remove Read 10 pages').click();
  await expect(page.locator('text=/^• /')).toHaveCount(3);
});

test('the daily-goals tracker counts ticked goals', async ({ page, seed }) => {
  await seed({}, '/challenge/c1');
  await expect(page.getByText('Your daily goals')).toBeVisible();
  await expect(page.getByText('0/2', { exact: true })).toBeVisible();
  await page.getByLabel('Drink 3 L water').click();
  await page.getByLabel('Stretch 10 min').click();
  await expect(page.getByText('2/2', { exact: true })).toBeVisible();
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
});
