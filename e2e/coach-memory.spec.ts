// Coach memory (REP-29): the coach offers to remember things, nothing is saved without Save, and saved
// memories go out with every coach request and can be edited or deleted.
import { addMemory, editMemory, MAX_MEMORIES, memoryForCoach, newSuggestions } from '../src/coachMemory';
import { expect, PROFILE, test } from './support/fixtures';

const at = '2026-12-01T00:00:00.000Z';

test('memory rules: tidy, no duplicates, capped', () => {
  const one = addMemory([], '  Bad   left knee:\nno jumping ', 'a', at);
  expect(one.list).toEqual([{ id: 'a', text: 'Bad left knee: no jumping', at }]);
  expect(addMemory(one.list, 'bad LEFT knee: no jumping', 'b', at).error).toMatch(/already remembers/);
  expect(addMemory([], '   ', 'c', at).error).toBeTruthy();
  const full = Array.from({ length: MAX_MEMORIES }, (_, i) => ({ id: `m${i}`, text: `fact ${i}`, at }));
  expect(addMemory(full, 'one more', 'x', at).error).toMatch(/up to 30/);
  expect(editMemory(one.list, 'a', 'Bad left knee', at).list[0].text).toBe('Bad left knee');
  expect(newSuggestions(['Bad left knee: no jumping', 'Trains mornings', 'trains mornings', ''], one.list)).toEqual(['Trains mornings']);
  expect(memoryForCoach(one.list)).toContain('- Bad left knee: no jumping');
  expect(memoryForCoach([])).toBe('');
});

test('coach offers to remember; Save keeps it, it is sent next time, and it can be edited and deleted', async ({ page, seed, store }) => {
  const sent: string[] = [];
  await page.route('**/coach/chat', async (r) => {
    const body = r.request().postDataJSON();
    sent.push(body.context);
    await r.fulfill({
      json: /knee/i.test(body.message)
        ? { reply: 'Got it. We will keep your knees happy.', remember: ['Bad left knee: no jumping', 'Hates burpees'] }
        : { reply: 'Lower day: hip thrusts and RDLs.', remember: [] },
    });
  });
  await seed({ profile: PROFILE }, '/coach');
  await page.getByRole('button', { name: 'Allow the AI coach' }).click();

  await page.getByPlaceholder('Message your coach…').fill('My left knee hurts when I jump, and I hate burpees');
  await page.getByPlaceholder('Message your coach…').press('Enter');
  await expect(page.getByText('Got it. We will keep your knees happy.')).toBeVisible();
  await expect(page.getByText('Remember this?')).toHaveCount(2);
  // nothing saved until Save
  expect((await store()).profile.coachMemory ?? []).toEqual([]);

  await page.getByRole('button', { name: 'Save' }).first().click();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByText('Remember this?')).toHaveCount(0);
  expect((await store()).profile.coachMemory.map((m: any) => m.text)).toEqual(['Bad left knee: no jumping']);

  // the next request carries the memory
  await page.getByPlaceholder('Message your coach…').fill('What should I train today?');
  await page.getByPlaceholder('Message your coach…').press('Enter');
  await expect(page.getByText('Lower day: hip thrusts and RDLs.')).toBeVisible();
  expect(sent[0]).not.toContain('Coach memory');
  expect(sent[1]).toContain('- Bad left knee: no jumping');

  // edit, add and delete on the memory screen
  await page.getByText('Memory (1)').click();
  await expect(page.getByText('Bad left knee: no jumping')).toBeVisible();
  await expect(page.getByText('Body', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Saved from chat · /)).toBeVisible();
  await page.getByRole('button', { name: 'Options: Bad left knee: no jumping' }).click();
  await page.getByRole('button', { name: 'Edit: Bad left knee: no jumping' }).click();
  await page.getByRole('textbox', { name: 'Edit' }).fill('Bad left knee: no jumping or deep lunges');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByPlaceholder('Tell your coach something…').fill('Home gym: dumbbells up to 50 lb');
  await page.getByRole('button', { name: 'Remember this' }).click();
  await expect
    .poll(async () => (await store()).profile.coachMemory.map((m: any) => m.text))
    .toEqual(['Bad left knee: no jumping or deep lunges', 'Home gym: dumbbells up to 50 lb']);
  await expect(page.getByText('Equipment', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Options: Home gym: dumbbells up to 50 lb' }).click();
  await page.getByRole('button', { name: 'Delete: Home gym: dumbbells up to 50 lb' }).click();
  await expect.poll(async () => (await store()).profile.coachMemory.length).toBe(1);
});
