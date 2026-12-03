import { ALL_CONSENTS, expect, test } from './support/fixtures';

/** A stand-in for the browser's speech recognition that "hears" window.__say. */
const fakeSpeech = () => {
  class FakeRecognition {
    onresult: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onend: (() => void) | null = null;
    start() {
      const said = (window as unknown as { __say?: string }).__say ?? 'hello';
      setTimeout(() => {
        this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: said }], { isFinal: true })] });
        this.onend?.();
      }, 50);
    }
    stop() {
      this.onend?.();
    }
    abort() {}
  }
  Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
};
const say = (page: import('@playwright/test').Page, words: string) => page.evaluate((w) => Object.assign(window, { __say: w }), words);

test.describe('voice to text', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(fakeSpeech);
  });

  test('word fields get a mic that types what you say; passwords, emails and numbers don’t', async ({ page, seed }) => {
    await page.goto('/welcome');
    await page.getByRole('button', { name: 'I have an account — sign in' }).click();
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
    await expect(page.getByLabel('Dictate Email')).toHaveCount(0);
    await expect(page.getByLabel('Dictate Password')).toHaveCount(0);

    await seed({}, '/target-new');
    await expect(page.getByLabel(/^Dictate Target/)).toHaveCount(0); // number field
    await say(page, 'lose four pounds before the trip');
    await page.getByLabel('Dictate Name (optional)').click();
    await expect(page.getByLabel('Name (optional)', { exact: true })).toHaveValue('Lose four pounds before the trip');
  });

  test('dictation adds to what is already typed', async ({ page, seed }) => {
    await seed({}, '/split-new');
    await page.getByText('Let your coach build it', { exact: true }).click();
    await page.getByRole('button', { name: 'Allow the AI coach' }).click();
    const box = page.getByLabel('Anything specific? (optional)', { exact: true });
    await box.fill('45 minutes max.');
    await say(page, 'no barbell squats');
    await page.getByLabel('Dictate Anything specific? (optional)').click();
    await expect(box).toHaveValue('45 minutes max. no barbell squats');
  });

  test('coach chat and workout notes have a mic', async ({ page, seed }) => {
    await seed({ consents: ALL_CONSENTS }, '/coach');
    // the account's own consent record wins over the phone's, so allow the coach as a person would
    await page.getByRole('button', { name: 'Allow the AI coach' }).click();
    await say(page, 'what should I train today');
    await page.getByLabel('Dictate a message').click();
    await expect(page.getByPlaceholder('Message your coach…')).toHaveValue('What should I train today');

    const w = { id: 'w1', title: 'Legs', startedAt: new Date().toISOString(), exercises: [] };
    await seed({ consents: ALL_CONSENTS, workouts: [w] }, '/workout/w1');
    await say(page, 'felt strong today');
    await page.getByLabel('Dictate notes').click();
    await expect(page.getByLabel('Workout notes')).toHaveValue('Felt strong today');
  });
});

test('no mic where the browser has no speech recognition (the keyboard mic still works)', async ({ page, seed }) => {
  await page.addInitScript(() => {
    Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined });
  });
  await seed({}, '/target-new');
  await expect(page.getByText('Name (optional)')).toBeVisible();
  await expect(page.getByLabel(/^Dictate/)).toHaveCount(0);
});

test.describe('log a set by voice', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(fakeSpeech);
  });

  test('no workout yet: starts one and adds squats with the numbers filled in, and Undo removes it', async ({ page, seed, store }) => {
    await seed({}, '/');
    await say(page, 'I just did a set of squats. 5 reps of 60 lbs.');
    await page.getByRole('button', { name: 'Log a set by voice' }).first().click();
    await expect(page.getByText(/Started a workout · Barbell Back Squat · 1 set · 5 × 60 lb/)).toBeVisible();
    let s = await store();
    const w = s.workouts.find((x: any) => !x.finishedAt);
    expect(w.exercises).toHaveLength(1);
    expect(w.exercises[0].name).toBe('Barbell Back Squat');
    expect(w.exercises[0].sets).toHaveLength(1);
    expect(w.exercises[0].sets[0]).toMatchObject({ reps: 5, done: true });
    expect(w.exercises[0].sets[0].weightKg).toBeCloseTo(27.2155, 3);

    await page.getByRole('button', { name: 'Undo' }).click();
    s = await store();
    expect(s.workouts.filter((x: any) => !x.finishedAt)).toHaveLength(0);
  });

  test('workout in progress: fills the next planned set of that exercise instead of adding a new one', async ({ page, seed, store }) => {
    const w = {
      id: 'w1',
      title: 'Lower A',
      startedAt: new Date().toISOString(),
      exercises: [
        {
          id: 'e1',
          name: 'Goblet Squat',
          category: 'strength',
          kind: 'weighted',
          sets: [
            { reps: 10, done: true, weightKg: 15 },
            { reps: 10, done: false },
            { reps: 10, done: false },
          ],
        },
      ],
    };
    await seed({ workouts: [w] }, '/workout/w1');
    await say(page, 'squats 10 reps at 35 pounds');
    await page.getByRole('button', { name: 'Log a set by voice' }).click();
    await expect(page.getByText(/Added · Goblet Squat · 1 set · 10 × 35 lb/)).toBeVisible();
    const sets = (await store()).workouts[0].exercises[0].sets;
    expect(sets).toHaveLength(3);
    expect(sets[1]).toMatchObject({ reps: 10, done: true });
    expect(sets[1].weightKg).toBeCloseTo(15.876, 2);
    expect(sets[2].done).toBe(false);
  });

  test('Undo only takes back the voice-logged set, not sets typed since', async ({ page, seed, store }) => {
    const w = {
      id: 'w1',
      title: 'Lower A',
      startedAt: new Date().toISOString(),
      exercises: [{ id: 'e1', name: 'Hip Thrust', category: 'strength', kind: 'weighted', sets: [{ reps: 8, done: true }] }],
    };
    await seed({ workouts: [w] }, '/workout/w1');
    await say(page, 'squats 5 reps at 60 pounds');
    await page.getByRole('button', { name: 'Log a set by voice' }).click();
    await expect(page.getByText(/Added · Barbell Back Squat/)).toBeVisible();
    // a set added and ticked by hand after the voice log
    await page.getByText('+ Add set').filter({ visible: true }).first().click();
    await page.getByLabel('Mark set done').filter({ visible: true }).first().click();
    await page.getByRole('button', { name: 'Undo' }).click();
    const ex = (await store()).workouts[0].exercises;
    expect(ex.map((e: any) => e.name)).toEqual(['Hip Thrust']);
    expect(ex[0].sets).toHaveLength(2);
    expect(ex[0].sets[1].done).toBe(true);
  });

  test('a workout left "in progress" since yesterday is not reused — voice starts a fresh one', async ({ page, seed, store }) => {
    const old = {
      id: 'old',
      title: 'Forgotten',
      startedAt: new Date(Date.now() - 26 * 3600e3).toISOString(),
      exercises: [{ id: 'e1', name: 'Hip Thrust', category: 'strength', kind: 'weighted', sets: [{ reps: 8, done: true }] }],
    };
    await seed({ workouts: [old] }, '/train');
    await say(page, 'squats 5 reps at 60 pounds');
    await page.getByRole('button', { name: 'Log a set by voice' }).first().click();
    await expect(page.getByText(/Started a workout · Barbell Back Squat/)).toBeVisible();
    const ws = (await store()).workouts;
    expect(ws.filter((x: any) => !x.finishedAt)).toHaveLength(1);
    const saved = ws.find((x: any) => x.id === 'old');
    expect(saved.finishedAt).toBeTruthy(); // kept, because it had a completed set
  });

  test('explains when it can’t tell what was done', async ({ page, seed, store }) => {
    await seed({}, '/train');
    await say(page, 'I did squats');
    await page.getByRole('button', { name: 'Log a set by voice' }).click();
    await expect(page.getByText(/Heard “I did squats”\. Didn’t catch the numbers/)).toBeVisible();
    expect((await store()).workouts).toHaveLength(0);
  });
});

test('without speech recognition you can type the same sentence', async ({ page, seed, store }) => {
  await page.addInitScript(() => Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined }));
  await seed({}, '/');
  await page.getByRole('button', { name: 'Type a set instead' }).click();
  await page.getByLabel('Describe the set').fill('3 sets of 10 bench at 135');
  await page.getByRole('button', { name: 'Log it' }).click();
  await expect(page.getByText(/Barbell Bench Press · 3 sets · 10 × 135 lb/)).toBeVisible();
  const ex = (await store()).workouts[0].exercises[0];
  expect(ex.sets).toHaveLength(3);
});
