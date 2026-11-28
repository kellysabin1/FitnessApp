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
