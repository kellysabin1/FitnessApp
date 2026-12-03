import { expect, MOCK, mockState, PROFILE, test } from './support/fixtures';

test.describe('accounts', () => {
  test('a new person can use rep. without an account, and nothing leaves the phone', async ({ page, store }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByText(/No account needed to start/)).toBeVisible();
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page).toHaveURL(/\/consent$/);
    await page.getByRole('checkbox', { name: /Terms of Use/ }).click();
    await page.getByRole('checkbox', { name: /health and fitness data/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/onboarding/);
    await page.getByPlaceholder('Your name').fill('Guest');
    await page.getByText('Continue').click();
    await page.getByText('Get stronger').click();
    for (let i = 0; i < 3; i++) await page.getByText('Continue').click();
    await page.getByText('Enter rep.').click();
    await expect(page).toHaveURL(/\/$/);
    const s = await store();
    expect(s.account).toBeFalsy();
    expect(s.profile.name).toBe('Guest');
    expect(Object.keys(s.consents).sort()).toEqual(['health_data', 'terms_privacy']);
    // no account was made and nothing was backed up
    const st = await mockState();
    expect(st.log.filter((l: any) => l.op === 'signup')).toEqual([]);
    expect(Object.keys(st.userData)).toEqual(['uA']);
  });

  test('making an account later confirms the email first, then backs up what is on the phone', async ({ page, seed, store }) => {
    // someone who has been using rep. without an account
    const agreed = { version: 1, granted: true, at: '2026-12-01T00:00:00.000Z' };
    await seed(
      {
        profile: { ...PROFILE, name: 'Phone Only' },
        // agreed on this phone before there was an account: queued until the account exists
        pendingConsents: [
          { ...agreed, kind: 'terms_privacy' },
          { ...agreed, kind: 'health_data' },
        ],
      },
      '/account',
      { signedIn: false },
    );
    await page.getByPlaceholder('you@example.com').fill('confirm-me@example.com');
    await page.getByPlaceholder('At least 8 characters').fill('secret123');
    // already agreed before starting, so no boxes to tick again
    await expect(page.getByRole('checkbox', { name: /Terms of Use/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Check your email')).toBeVisible();
    await expect(page.getByText(/confirm-me@example.com/)).toBeVisible();
    const signup = (await mockState()).log.find((l: any) => l.op === 'signup');
    expect(signup.redirectTo).toMatch(/\/auth-callback$/);

    // signing in before confirming explains why, and offers to resend
    await page.getByRole('button', { name: /I’ve confirmed/ }).click();
    await expect(page.getByText(/Confirm your email first/)).toBeVisible();
    await page.getByRole('button', { name: 'Resend the email' }).click();
    await expect.poll(async () => (await mockState()).log.some((l: any) => l.op === 'resend')).toBe(true);
    expect((await store()).account).toBeFalsy();

    // tapping the link in the email signs them in and carries on with setup
    const { link } = await (await fetch(`${MOCK}/__confirm?email=confirm-me@example.com`)).json();
    await page.goto(link);
    await expect(page.getByText('Pick your @username')).toBeVisible();
    expect(page.url()).not.toContain('access_token');
    await page.getByPlaceholder('kelly', { exact: true }).fill('phoneonly');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect
      .poll(async () => Object.values((await mockState()).userData).some((u: any) => u.profile?.name === 'Phone Only'), { timeout: 15_000 })
      .toBe(true);
    // what they agreed to before the account existed is now in the account's consent log
    await expect
      .poll(async () =>
        (await mockState()).consents
          .filter((c: any) => c.user_id.startsWith('uN'))
          .map((c: any) => c.kind)
          .sort(),
      )
      .toEqual(['health_data', 'terms_privacy']);
  });

  test('an expired confirmation link explains what to do', async ({ page }) => {
    await page.goto('/auth-callback#error=access_denied&error_code=otp_expired');
    await expect(page.getByText(/This link has expired/)).toBeVisible();
    expect(page.url()).not.toContain('error=');
  });

  test('signing in on a new phone restores profile, body log and custom exercises', async ({ page, store }) => {
    await page.goto('/welcome');
    await page.getByRole('button', { name: 'I have an account — sign in' }).click();
    await page.getByText('Sign in', { exact: true }).first().click();
    await page.getByPlaceholder('you@example.com').fill('kelly@example.com');
    await page.getByPlaceholder('Your password').fill('secret123');
    await page.getByText('Sign in', { exact: true }).last().click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(async () => (await store()).profile?.name).toBe('Kelly R');
    const s = await store();
    expect(s.profile.stepGoal).toBe(9000);
    expect(s.body).toHaveLength(1);
    expect(s.body[0].weightKg).toBe(64.5);
    expect(s.customExercises.some((e: any) => e.name === 'Banded Walk')).toBe(true);
    // steps come back too
    expect(Object.values(s.health).some((d: any) => d.steps === 6543)).toBe(true);
  });

  test('a different person on the same phone starts clean', async ({ page, store }) => {
    await page.goto('/');
    await page.evaluate(() =>
      localStorage.setItem(
        'rep-store-v1',
        JSON.stringify({
          state: {
            onboarded: true,
            units: 'metric',
            dataOwner: 'uOther',
            profile: { name: 'Other', goals: [], experience: 'beginner', daysPerWeek: 3, stepGoal: 8000, equipment: '', notes: '' },
            workouts: [
              { id: 'wX', title: 'Not yours', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), exercises: [] },
            ],
            body: [{ id: 'bX', date: '2026-11-01', weightKg: 99 }],
            health: {},
            coach: [],
            pendingDeletes: [],
            pendingBodyDeletes: [],
            customExercises: [],
            server: { url: '', token: '' },
          },
          version: 0,
        }),
      ),
    );
    await page.goto('/welcome');
    await page.getByRole('button', { name: 'I have an account — sign in' }).click();
    await page.getByText('Sign in', { exact: true }).first().click();
    await page.getByPlaceholder('you@example.com').fill('kelly@example.com');
    await page.getByPlaceholder('Your password').fill('secret123');
    await page.getByText('Sign in', { exact: true }).last().click();
    await expect.poll(async () => (await store()).profile?.name).toBe('Kelly R');
    const s = await store();
    expect(s.workouts.some((w: any) => w.id === 'wX')).toBe(false);
    expect(s.body.some((b: any) => b.id === 'bX')).toBe(false);
    expect(s.units).toBe('us');
  });

  test('signing out clears the phone and returns to welcome', async ({ page, seed, store }) => {
    await seed(
      { workouts: [{ id: 'w1', title: 'Legs', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), exercises: [] }] },
      '/account',
    );
    await page.getByText('Sign out', { exact: true }).last().click();
    await expect(page).toHaveURL(/\/welcome$/);
    const s = await store();
    expect(s.account).toBeFalsy();
    expect(s.workouts ?? []).toHaveLength(0);
  });
});
