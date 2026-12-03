# rep. — backlog

Two parts: **Part 1 — Hardening** (security, compliance, delivery; REP-1…12) and
**Part 2 — Product** (features from the product owner's list; REP-13…28, drafts awaiting detail).

# Part 1 — Hardening

Source: risks in [ARCHITECTURE.md §7](ARCHITECTURE.md#7-known-gaps--recommendations-prioritized).
Sizes: **S** ≤ ½ day · **M** 1–2 days · **L** 3–5 days. Priority: **P0** before inviting anyone beyond
close friends · **P1** before a public/beta launch · **P2** soon after.

**Done:** REP-1, REP-2, REP-15, REP-19, REP-25. APP_TOKEN still accepted for one release (set `ALLOW_APP_TOKEN=false` on rep-coach to retire it).

Suggested order: REP-1 → REP-2 → REP-3 → REP-6 → REP-4 → REP-5 → REP-7 → REP-8 → REP-9 → REP-10 → REP-11 → REP-12

---

## Epic A — Coach access & API protection

### REP-1 · Authenticate AI coach requests per user (replace shared APP_TOKEN) — ✅ Done

**Type:** Security · **Priority:** P0 · **Size:** M · **Depends on:** —

**Why:** `/coach/*` is protected by one shared bearer secret. Anyone holding it can spend the Anthropic
budget, and access can't be revoked per person.

**Scope**

- `/coach/chat` and `/coach/plan` accept the caller's Supabase access token (same verification as `/push/activity`).
- Optional allow-list: a `coach_access` table (or `profiles.coach_enabled` flag) so coach access can be granted/revoked per user.
- App sends the Supabase token automatically; the "Coach link / Coach password" settings are removed for signed-in users.
- Keep APP_TOKEN working for one release behind a flag, then remove.

**Acceptance criteria**

- [ ] Request with no/invalid/expired JWT → `401`; valid JWT for a user without coach access → `403`.
- [ ] Valid JWT for an enabled user → coach responds as today.
- [ ] Revoking a user's access takes effect on their next request without redeploying.
- [ ] Coach tab shows "Coach not set up" / "Ask for coach access" states for signed-out or non-enabled users.
- [ ] APP_TOKEN removed from Render and the codebase in the follow-up release; docs updated.

### REP-2 · Rate-limit the API — ✅ Done

**Type:** Security · **Priority:** P0 · **Size:** S · **Depends on:** REP-1 (for per-user limits)

**Scope**

- Per-user limits on `/coach/*` (e.g. 30 chat messages/day, 5 plans/day) and per-IP limits on all routes.
- Limits configurable via env vars; `429` with a friendly `retry-after` message the app displays.
- Return generic errors only (no stack traces / upstream error bodies).

**Acceptance criteria**

- [ ] Exceeding a limit returns `429` + `Retry-After`; the app shows "You've hit today's coach limit — back tomorrow."
- [ ] Limits survive a server restart (store counts in Supabase, not memory) or the trade-off is documented.
- [ ] A load test (e.g. 100 rapid requests) can't push Anthropic usage past the configured cap.

### REP-3 · Tighten CORS and Anthropic spend alerting — ✅ Done in code (CORS limited to the rep-app site + localhost; security headers on the web app). **Owner step left:** spend limit + alerts in the Anthropic Console (see HOW-IT-WORKS → Costs).

**Type:** Security · **Priority:** P1 · **Size:** S · **Depends on:** —

**Scope**

- Restrict `Access-Control-Allow-Origin` to the rep-app origin (env `APP_URL`) instead of `*`.
- Confirm Anthropic Console monthly spend limit is set; add an email alert at 50% / 80%.

**Acceptance criteria**

- [ ] Browser requests from any other origin are rejected by CORS; the app still works.
- [ ] Spend limit + alerts documented in `docs/HOW-IT-WORKS.md` with the owner's name.

---

## Epic B — Account integrity

### REP-4 · Email verification + bot protection on sign-up

**Type:** Security · **Priority:** P1 · **Size:** M · **Depends on:** custom SMTP provider account

**Why:** Confirmation is off (free-tier SMTP is rate-limited), so anyone can register with any email.

**Scope**

- Configure custom SMTP in Supabase (e.g. Resend/Postmark/SES) with a sending domain (SPF/DKIM).
- Turn **Confirm email** on; app handles the "check your inbox" state and resend. (App side done Dec 2026: check-your-inbox screen, resend, `/auth-callback` deep link. Dashboard switch and SMTP still to do.)
- Enable Supabase CAPTCHA (hCaptcha/Turnstile) on sign-up and password reset.
- Password reset deep-links back into the app and sets a new password.

**Acceptance criteria**

- [ ] New accounts can't sign in until the email is confirmed; the app explains this clearly.
- [ ] Confirmation and reset emails arrive within 1 minute and aren't marked as spam (test Gmail + iCloud).
- [ ] Automated sign-up without solving CAPTCHA fails.
- [ ] Existing accounts are unaffected.

### REP-5 · Account & data deletion — ✅ Done (You → Privacy & your data: download JSON export, delete account with password + DELETE; cascade verified by rls_test T59–T62)

**Type:** Privacy / Compliance · **Priority:** P1 · **Size:** M · **Depends on:** —

**Scope**

- "Delete my account" in You → Account: deletes the auth user (server endpoint using service role) — cascades
  remove profile, friendships, memberships, workouts, steps, feed, reactions, push subscriptions.
- "Export my data" (JSON download of workouts, body log, steps).
- Local "Erase all data" remains for on-device data.

**Acceptance criteria**

- [ ] After deletion, no rows reference the user in any table (verified by a SQL check added to `rls_test.sql` or a new test).
- [ ] The user is signed out on all devices; friends' feeds no longer show their items.
- [ ] Export contains all of the user's synced data in a documented format.

---

## Epic C — Privacy & legal readiness

### REP-6 · Privacy policy, terms and in-app consent — ✅ Built (policy + terms in-app, data inventory in docs/PRIVACY.md, consent log; consent at sign-up, for existing accounts, before the AI coach and on joining challenges; enforced on the server). **Left:** lawyer review, privacy contact email, Anthropic retention figure.

**Type:** Compliance · **Priority:** P0 (before inviting non-friends) · **Size:** M (+ legal review) · **Depends on:** REP-5 for deletion wording

**Why:** The app stores consumer health data (workouts, weight, sleep, HR/HRV) and sends some of it to an
AI provider. State consumer-health-data laws (e.g. Washington's My Health My Data Act) and App Store review
require clear disclosure and consent.

**Scope**

- Privacy policy + terms (hosted pages under the rep-app domain, linked from onboarding and You tab).
- Data inventory: what's collected, where it's stored (device, Supabase, Anthropic, Render), retention, sub-processors.
- Explicit consent screens: (a) account creation, (b) first use of the AI coach — "your profile and recent
  health data are sent to Anthropic to generate advice", (c) joining a challenge — "members will see your
  workouts and steps from the challenge dates".
- Confirm Anthropic API data-retention terms and record them in the data inventory.

**Acceptance criteria**

- [ ] Policy and terms reviewed by someone qualified (legal/compliance) and published.
- [ ] Consent captured and timestamped (`profiles.consented_at`, `coach_consented_at`); features blocked until accepted.
- [ ] Data inventory committed to `docs/`.

### REP-7 · Licensed visual assets audit — ✅ Done (docs/ASSETS.md; all textures generated in-house, fonts OFL, unused template font removed)

**Type:** Compliance · **Priority:** P1 · **Size:** S · **Depends on:** —

**Scope**

- Inventory every image/texture/font with its source and license (`docs/ASSETS.md`).
- Current textures are generated in-repo; fonts are Google Fonts (OFL). Any future Pinterest/photo assets
  require a license or replacement.

**Acceptance criteria**

- [ ] Every file in `assets/` and `public/` has a recorded source + license.
- [ ] No unlicensed third-party imagery ships.

---

## Epic D — Delivery pipeline & quality

### REP-8 · CI pipeline + branch protection — ✅ CI added (`.github/workflows/ci.yml`: lint, types, format, server tests + build, `npm audit` high/critical, database tests, e2e; Dependabot weekly). Branch protection: see HANDOFF §8.

**Type:** DevOps · **Priority:** P0 · **Size:** M · **Depends on:** REP-9, REP-10 (can land incrementally)

**Scope**

- GitHub Actions on every PR: install, `tsc --noEmit` (app + server), ESLint, server build, Playwright e2e
  against the web export, and the RLS suite against a Postgres service container.
- Protect `main`: PRs required, checks must pass, no force-push. Render deploys only from `main`.
- Dependabot (or Renovate) for npm updates; `npm audit --omit=dev` in CI (fail on high/critical).

**Acceptance criteria**

- [ ] A PR that breaks types, lint, an e2e flow or an RLS assertion can't be merged.
- [ ] Direct pushes to `main` are blocked.
- [ ] CI runs in < 10 minutes.

### REP-9 · Commit the end-to-end test suite — ✅ Done (`npm run e2e`: 23 Playwright specs in e2e/ against a mock backend, under production security headers; `npm run test:db`: 63 database checks)

**Type:** QA · **Priority:** P0 · **Size:** S · **Depends on:** —

**Scope**

- Move the existing Playwright scripts (onboarding, live workout, past workout, coach states incl. wrong
  password, social screens, challenge builder) into `e2e/` as `@playwright/test` specs with an iPhone profile.
- Add `npm run e2e`; mock the coach server and Supabase for deterministic runs.

**Acceptance criteria**

- [ ] `npm run e2e` passes locally and in CI from a clean checkout.
- [ ] Each spec asserts outcomes (stored data, visible text), not just "no crash".

### REP-10 · Linting & formatting — ✅ Done (`npm run lint` ESLint/expo config, zero warnings; Prettier config + `npm run format:check`)

**Type:** DevEx · **Priority:** P1 · **Size:** S · **Depends on:** —

**Acceptance criteria**

- [ ] `npx expo lint` configured; Prettier config committed; codebase passes with zero errors.
- [ ] Runs in CI (REP-8).

### REP-11 · Error tracking & uptime monitoring — ✅ Done without a third-party account (scrubbed error reports from app + server into Supabase `error_events`; database pings rep-coach every 5 min; owner gets a push for new errors and after downtime). Instant down-alerts by email arrive with REP-4's email provider.

**Type:** Observability · **Priority:** P1 · **Size:** S · **Depends on:** REP-6 (disclose in privacy policy)

**Scope**

- Sentry (or similar) for app and server, with PII scrubbing (no emails, no health values in events).
- Uptime check on `rep-coach/health` with alerting.

**Acceptance criteria**

- [ ] A forced error in app and server appears in the dashboard within a minute, with no PII.
- [ ] Downtime > 5 minutes triggers an alert to the owner.

### REP-12 · Staging environment + automated DB migrations

**Type:** DevOps · **Priority:** P2 · **Size:** L · **Depends on:** REP-8

**Scope**

- Second Supabase project (staging) and Render preview environments per PR.
- Convert `schema.sql` into Supabase CLI migrations; CI applies them to staging on merge, production on release.

**Acceptance criteria**

- [ ] Schema changes reach production only via a migration that has run on staging.
- [ ] No manual SQL-editor steps in the release checklist.

---

## Not in this batch (tracked for later)

- Upgrade hosting tiers before real users depend on the app (Render no-sleep, Supabase backups/no pausing).
- ~~Native iOS build + on-device verification of HealthKit/RingConn~~ ✅ 2026-12-02 (Oura still untested on device).

---

# Part 2 — Product backlog (drafts)

From the product owner's "App Backlog" list. These are **drafts**: scope and acceptance criteria are a
starting point, and each has **Open questions** to answer in refinement. Priority is **TBD** until the
product owner ranks them; sizes are rough estimates.

## Epic E — Accounts everywhere

### REP-13 · Account for the whole app, not just the Friends tab — ✅ Done (account required; profile, settings, custom exercises, body log, workouts and steps sync; body log owner-only)

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** REP-4 (email verification) recommended

**Today:** the app works fully signed-out; an account is only needed for Friends & challenges.

**Draft scope**

- Sign up / sign in becomes part of onboarding; profile, goals, body log and settings sync to the account
  (today only finished workouts and steps sync).
- Existing on-device data is uploaded on first sign-in; signing in on a new phone restores everything.
- Coach access tied to the account (pairs naturally with REP-1).

**Draft acceptance criteria**

- [ ] A new user can't reach the main tabs without an account (or an explicit "continue offline" if kept).
- [ ] Signing in on a second device restores profile, goals, body log, workouts, steps and settings.
- [ ] Existing users are prompted once to create an account; their local data is preserved and uploaded.

**Open questions:** Is an offline / no-account mode still allowed? Should body weight and measurements be
visible to challenge-mates (today: no)?

## Epic F — Brand voice & audience

### REP-14 · Broaden the audience while keeping the aesthetic — ✅ Done (voice: calm & confident; no tone picker)

**Type:** UX / Content · **Priority:** TBD · **Size:** S · **Depends on:** —

**Draft scope**

- Keep the palette, textures, typography and line-heart; make copy and defaults gender-neutral.
- Review onboarding goal labels, coach suggestions and templates for gendered assumptions
  (e.g. coach prompt chip "Give me 3 new glute exercises", goal "Build glutes & legs" as a lead option).
- Optional: let users pick a coach tone (e.g. hype / calm / no-nonsense) instead of one personality.

**Draft acceptance criteria**

- [ ] No gendered copy remains in the app or coach system prompt (checklist reviewed with product owner).
- [ ] Visual identity (colours, textures, fonts) unchanged.

### REP-15 · Remove the "that girl" voice from copy — ✅ Done

**Type:** Content · **Priority:** TBD (quick win) · **Size:** S · **Depends on:** part of REP-14

Current strings to rewrite (with location):

| Where                                       | Current copy                       |
| ------------------------------------------- | ---------------------------------- |
| Today header (`app/(tabs)/index.tsx`)       | fallback name "gorgeous"           |
| Workout finish (`app/workout/[id].tsx`)     | "1 = rough · 5 = that girl"        |
| Progress header (`app/(tabs)/progress.tsx`) | "Proof you're glowing up."         |
| You header (`app/(tabs)/you.tsx`)           | "{name} era."                      |
| Onboarding (`app/onboarding.tsx`)           | "Your strongest era starts here."  |
| Friends card (`app/(tabs)/friends.tsx`)     | "Accountability, but cute"         |
| New challenge (`app/challenge-new.tsx`)     | placeholder "Glute girls November" |

**Draft acceptance criteria**

- [ ] All strings above replaced with approved copy (product owner sign-off on a copy sheet).
- [ ] Coach persona prompt reviewed for the same tone.

**Open questions:** Desired voice in one sentence (e.g. "calm, confident, a little dry")?

## Epic G — Goals

### REP-16 · More customizable goals — ✅ Done as **targets** (Progress tab: lift, body weight, run time, steps/day, workouts/week, waist/hips/body fat, or anything custom — each with a timeframe, on-pace tracking and an AI plan)

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** —

**Today:** goals are a fixed list of categories (get stronger, lose fat…) plus goal weight and step goal.

**Draft scope**

- Measurable custom goals with a target and optional deadline, e.g. "Hip thrust 225 lb", "Run 5K under 30 min",
  "Waist 28 in", "4 workouts/week", "10,000 steps/day", or free-text.
- Goal types: lift (exercise + weight × reps), body metric, frequency, steps, cardio time/distance, custom.
- Goals feed the AI coach context.

**Draft acceptance criteria**

- [ ] User can create, edit, pause and delete goals of each type.
- [ ] Each goal shows current value vs. target, computed from logged data where possible.

### REP-17 · Goal history and progress over time — ✅ Done (editing a target keeps the old version in its history; trend chart with target line; mark done / archive, finished targets stay viewable)

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** REP-16

**Draft scope**

- Keep a history when a goal changes (old target, new target, date) instead of overwriting it.
- Progress chart per goal (value over time with the target line and any changes marked); completed goals archive.

**Draft acceptance criteria**

- [ ] Changing a goal's target creates a history entry; the chart shows the change point.
- [ ] Completed goals are kept and viewable with the completion date.

**Open questions:** Should goals sync/share with challenge-mates? Celebrate completions (notification/feed)?

## Epic H — Workout logging

### REP-18 · Compare against previous workouts — ✅ Done as scoped (weight & reps only: "last time" line + ↑ on sets that beat it)

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** —

**Today:** last session's numbers prefill new sets; PRs (estimated 1RM) are listed on the Train tab.

**Draft scope**

- In the logger, show "last time" per exercise (date, sets × reps × weight) and the delta as you log
  (e.g. "+5 lb vs last time", "+2 reps").
- Per-exercise history screen: sessions list, best set, e1RM and volume trend charts.
- Workout summary on finish: volume/duration vs. the last similar workout, new PRs highlighted.

**Draft acceptance criteria**

- [ ] Each exercise card shows the previous session and a live delta.
- [ ] Tapping an exercise opens its history with at least e1RM and volume charts.
- [ ] Finishing a workout shows a comparison summary and any PRs.

### REP-19 · Warm-up vs working sets — ✅ Done

**Type:** Feature · **Priority:** TBD · **Size:** S · **Depends on:** —

**Draft scope**

- Set type per set: warm-up / working (optionally drop set / failure).
- Warm-up sets are excluded from volume, PRs, e1RM, comparisons and challenge stats.

**Draft acceptance criteria**

- [ ] User can mark a set as warm-up in one tap; it's visually distinct.
- [ ] Warm-ups don't change PRs or volume; existing sets default to "working".

### REP-20 · Bigger exercise library + save custom exercises — ✅ Done (20+ single-leg/arm moves incl. Single-Leg Leg Press; custom exercises saved to "Yours")

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** —

**Today:** ~90 built-in exercises. A typed-in name can be added to a workout, but it isn't saved to the
library, so it doesn't show up in search next time.

**Draft scope**

- Expand the library, especially **unilateral** options (single-leg RDL, single-leg hip thrust, single-leg
  press, Cossack squat, single-arm row/press/pulldown, single-arm cable work, etc.).
- Mark exercises as unilateral and allow per-side logging (left/right reps) where relevant.
- "Not finding it? Create exercise": name, category, muscle group, type (weights / bodyweight / time /
  distance) → saved to the user's library (synced to the account once REP-13 lands).

**Draft acceptance criteria**

- [ ] Search returns custom exercises alongside built-ins; they can be edited and deleted.
- [ ] At least N new unilateral exercises added (N agreed with product owner).

**Open questions:** Per-side logging required, or just the exercise name? Should custom exercises be
shareable inside challenge plans? (Plans already accept free-text names.)

## Epic I — Reminders & notifications

### REP-21 · Reminders to log workouts — ✅ Push done (default 8 pm, your own time in 30-min steps, only if nothing logged that day, "Rest day today" skips it; You → Reminders). Email built but switched off until an email provider key is added (with REP-4).

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** REP-13 (needs account email), REP-4 (email sending)

**Draft scope**

- User-set schedule (days + time) and/or "nudge me if I haven't logged by X on a training day".
- Delivery via **email** (as requested) and/or push (already built for friends).
- Unsubscribe link in every email; per-reminder on/off.

**Draft acceptance criteria**

- [ ] Reminders send at the user's local time; none sent if a workout was already logged that day.
- [ ] One-click unsubscribe works; preference saved.

**Open questions:** Email only, or push too? Weekly summary email?

### REP-22 · Reminders to log meals

**Type:** Feature · **Priority:** TBD · **Size:** S · **Depends on:** REP-21, REP-28

Same mechanism as REP-21, scheduled around meal times. Only meaningful once meal tracking exists (REP-28).

## Epic J — Friends & challenges

### REP-23 · Clearer, more descriptive points system — ✅ Done (tap a score for the breakdown; ⓘ explains the rules)

**Type:** Feature / UX · **Priority:** TBD · **Size:** M · **Depends on:** —

**Today:** fixed rules (workout +10, 1,000 steps +1, step goal +5, streak day +3, plan bonus +5); the
leaderboard shows totals plus a few stats.

**Draft scope**

- "How scoring works" sheet on every challenge.
- Points breakdown per person (tap a row → points by category and by day).
- Feed items show points earned ("+10 · Lower body").
- Option to weight categories differently per challenge (see REP-24).

**Draft acceptance criteria**

- [ ] Any member can see exactly why each person has their score.
- [ ] Breakdown totals always equal the leaderboard total (verified by SQL test).

**Open questions:** What felt unclear today — the rules, the numbers, or both? Points for things like
duration, effort, PRs, or Pilates/cardio specifically?

### REP-24 · More customizable challenges (times, details) — ✅ Done (custom length 1–120 days, goal/house rules, up to 3 daily tasks at +2 points each)

**Type:** Feature · **Priority:** TBD · **Size:** M · **Depends on:** REP-23

**Draft scope**

- Custom start/end dates and times (not just presets); time zone shown.
- Edit after creation (creator): name, description/rules text, end date, step goal, plan, scoring weights.
- Optional: cover texture/colour, max members, weekly targets (e.g. "3 plan workouts per week").

**Draft acceptance criteria**

- [ ] Creator can edit details; members see a "challenge updated" feed item.
- [ ] Changing scoring recalculates the leaderboard consistently.

**Open questions:** Which "times" matter — start/end times, workout windows (e.g. "before 9am counts double"),
or deadlines per plan workout?

### REP-25 · Creator can delete a challenge — ✅ Done

**Type:** Feature · **Priority:** TBD (quick win) · **Size:** S · **Depends on:** —

**Today:** the database already allows the creator to delete a challenge (and members to leave); there's
no button for it.

**Draft scope**

- "Delete challenge" (creator only) with a confirmation step; removes members, feed and reactions.
- Members get a notification/feed note before deletion, or it disappears from their list.
- Optional: transfer ownership instead of deleting.

**Draft acceptance criteria**

- [ ] Only the creator sees and can use Delete (also enforced by RLS — already in place).
- [ ] After deletion the challenge disappears for all members; their own workouts are untouched.

## Epic K — Data & intelligence

### REP-26 · Import data from health apps — ✅ Apple Health part done (native iPhone app on TestFlight since 2026-12-02)

**Type:** Feature · **Priority:** TBD · **Size:** L · **Depends on:** —

**Done**

- Native iPhone build via EAS → TestFlight (Apple Developer Program in place); over-the-air JS updates with `expo-updates`.
- Apple Health connects on the owner's iPhone: steps, sleep, resting HR, HRV, active calories, weigh-ins.
- RingConn comes in through Apple Health (RingConn has no public API, re-checked 2026-12-02). Steps use the single
  device that counted the most that day instead of Apple's merged total, which favours the iPhone
  (`src/health/steps.ts`, tested in `e2e/steps.spec.ts`).

**Left (only if wanted)**

- Oura sign-in is built but not yet tried on a real phone (owner uses RingConn).
- Android / Google Health Connect — no Android build exists; owner to decide if Android is in scope.
- More RingConn metrics from Apple Health (blood oxygen, respiratory rate, skin temperature) — owner said not needed for now.

**Later ideas**

- Additional sources to evaluate: Strava, Garmin, Fitbit/Google Health Connect, Whoop, Strong/Hevy CSV import
  (bring over past workout history).
- One-time history import vs. ongoing sync per source.

**Draft acceptance criteria**

- [ ] Each supported source has connect / disconnect / last-synced status.
- [ ] Imported workouts are de-duplicated against manual logs.

**Open questions:** Which apps first? Workout history import, daily metrics, or both?

### REP-27 · AI personal trainer — next iteration — ✅ Splits part done (split folders on Train, rolling "Up next", AI-built / ready-made / your own splits, coach plan → startable workouts or saved, coach suggests targets, a coach plan per target)

**Type:** Feature · **Priority:** TBD · **Size:** TBD · **Depends on:** REP-1 (per-user coach auth)

**Today:** chat + weekly plan (focus, recommendations, step goal, recovery) using profile, goals, recent
workouts, PRs and wearable data.

**Owner's priorities (2026-12-02):** memory of preferences → **REP-29**; suggestions from historical workout data
to reach goals → **REP-30**. Other ideas, not prioritised: Candidate ideas: turn a coach plan into a
startable workout or a challenge plan in one tap; coach adjusts weights/reps set-by-set during a workout;
proactive weekly check-in notification; uses goals from REP-16; remembers preferences between chats.

### REP-29 · Coach remembers your preferences — ✅ Done (stored as `profile.coachMemory` inside `user_data.profile`, so it's owner-only, synced, exported and deleted with the account without a schema change; Coach tab → Memory, You → What your coach remembers)

**Type:** Feature · **Priority:** Next (owner, 2026-12-02) · **Size:** M · **Depends on:** REP-27, REP-6 (privacy wording)

**Today:** the coach only sees the last 20 chat messages, so anything said earlier ("bad left knee", "no
barbell at home", "I hate burpees", "mornings only, 45 min max") is forgotten.

**Scope**

- A short **"What your coach knows about you"** list (preferences, injuries/limits, equipment, schedule, likes /
  dislikes), stored with the account and sent with every coach request.
- The coach proposes new memories from chat ("Remember that you train mornings only?"); nothing is saved
  without the user tapping **Save**. Users can view, edit and delete each item (You → Coach memory).
- Plans, splits and target plans respect saved preferences (e.g. never program an exercise the user dislikes or
  can't do).

**Acceptance criteria**

- [ ] After saving "no barbell", a new weekly plan and an AI split contain no barbell exercises.
- [ ] Each memory can be edited and deleted; deleting removes it from the next coach request.
- [ ] Memories are owner-only in the database (RLS check added) and included in data export / account deletion.
- [ ] Privacy policy and `docs/PRIVACY.md` list the new data.

### REP-30 · Coach uses your full workout history to suggest improvements

**Type:** Feature · **Priority:** Next (owner, 2026-12-02) · **Size:** M–L · **Depends on:** REP-16 (targets), REP-29

**Today:** the coach sees the last 12 workouts and the top 10 PRs, so it can't spot longer-term patterns.

**Scope**

- Summarise the user's whole history on the phone before sending it (minimum data, no raw logs): per main lift the
  trend over 4 / 12 / 26 weeks, stalls (no progress in 3+ weeks), weekly volume per muscle group, training
  frequency and consistency, missed planned workouts, and step/sleep trends.
- Coach gives **specific, goal-linked suggestions**, e.g. "Squat has stalled for 4 weeks: drop to 3×5 at 85% and
  add a pause squat", "Glutes get half the volume of quads for your glute goal", "You miss Friday workouts: move
  Lower B to Saturday".
- A **"How to improve"** card on Progress (refreshed weekly or on demand) with 2–4 suggestions, each with a
  one-tap action where possible (update the split, adjust a target, add an exercise).

**Acceptance criteria**

- [ ] With seeded history containing a 4-week squat stall, the coach names the stall and suggests a fix.
- [ ] Every suggestion links to the user's goal or a target and cites the numbers it's based on.
- [ ] Summary sent to the coach stays under a fixed size regardless of history length; no health values in logs.
- [ ] Uses saved preferences from REP-29 (no suggestions that contradict them).

### REP-28 · Meal / calorie intake tracker

**Type:** Feature · **Priority:** TBD · **Size:** L · **Depends on:** — (REP-22 depends on this)

**Draft scope (to confirm)**

- Log meals with calories and macros (protein/carbs/fat); daily targets based on goals.
- Food search (needs a nutrition database/API — e.g. USDA FoodData Central, Open Food Facts), barcode scan
  (native), quick-add calories, saved meals.
- Daily/weekly summary; feeds the AI coach context.

**Draft acceptance criteria**

- [ ] User can log a meal in under 30 seconds via search or quick-add.
- [ ] Daily totals vs. targets are visible on Today.

**Open questions:** Full macro tracking or calories only? Should nutrition ever be visible to challenge-mates?
Privacy: eating data is sensitive — needs explicit coverage in REP-6.

---

## Product decisions — round 1 (from the product owner)

| #   | Topic                   | Decision                                                                                                                                                                                                                             |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Accounts                | **Required for the whole app.** Existing Friends-tab accounts become full accounts.                                                                                                                                                  |
| 2   | Body stats              | **Always private** — never visible to challenge-mates.                                                                                                                                                                               |
| 3–4 | Voice                   | Calm and confident; keep the elegant aesthetic, drop "that girl" energy (men use it too). No tone picker.                                                                                                                            |
| 5   | Goals                   | No single goal type matters most. Selected goals should shape the **pre-built workouts shown**, the **AI coach**, and **progress tracking**.                                                                                         |
| 6   | Targets                 | Overall goals have **no deadlines**; add **actionable targets** with a timeframe and a plan (e.g. "−2 lb in 3 weeks", "mile 7:00 → 6:00 in 8 days"). One **progress/goal tracker page** combining goals, targets, plan and progress. |
| 7   | Comparisons             | Weight and reps only. ✅ shipped.                                                                                                                                                                                                    |
| 8   | Unilateral              | Log the exercise only (no left/right). ✅                                                                                                                                                                                            |
| 9   | Exercises               | Single-leg leg press. ✅                                                                                                                                                                                                             |
| 10  | Reminders               | **Email + push**, each switchable in settings. Send **by 8 pm local time if no workout logged that day**; skip if one was.                                                                                                           |
| 11  | Points                  | Tap a score to see where it came from + an info button with the rules. ✅ shipped.                                                                                                                                                   |
| 12  | New point sources       | Not now.                                                                                                                                                                                                                             |
| 13  | Challenges              | Custom length ✅. **Goals and tasks** of the challenge customizable during setup (open question below).                                                                                                                              |
| 14  | Health import           | The most commonly used apps.                                                                                                                                                                                                         |
| 15  | AI trainer + Train page | Coach plans become **real, startable workouts**. Train page gets **folders/splits**: build your own split (e.g. your 5 weekly workouts), have **AI generate a split from your goals**, or use built-in workouts.                     |
| 16  | Meals                   | As much macro data as possible, but **no manual entry of nutrition facts** — needs a design discussion (later).                                                                                                                      |
| 17  | Priority                | Do small changes now; rank the rest by size.                                                                                                                                                                                         |

## Size ranking of what's left (smallest → largest)

| Size               | Ticket                                                                                                       | Notes / dependencies                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S**              | REP-9 Commit the e2e test suite                                                                              | 9 Playwright scripts already exist; move into the repo + `npm run e2e`                                                                                            |
| **S**              | REP-10 Lint & formatting                                                                                     |                                                                                                                                                                   |
| **S**              | REP-7 Assets licence audit                                                                                   | Textures are generated in-repo; fonts are OFL                                                                                                                     |
| **S**              | REP-11 Error tracking & uptime                                                                               | Needs a Sentry account                                                                                                                                            |
| **S**              | REP-3 Lock CORS to the app's address                                                                         | Small, but needs you to test right after deploy                                                                                                                   |
| **M**              | REP-24b Challenge tasks                                                                                      | Depends on the answer to the open question below                                                                                                                  |
| **M**              | REP-5 Delete account + export data                                                                           | Pairs with REP-13                                                                                                                                                 |
| **M**              | REP-8 CI + branch protection                                                                                 | After REP-9/10                                                                                                                                                    |
| **M–L**            | REP-13 Accounts required + full sync                                                                         | Sign-up in onboarding; sync profile, settings, custom exercises, splits, goals; body stats stay private (owner-only). **Unblocks** reminders, splits sync, goals. |
| **M–L**            | REP-4 + REP-21 Email (verification) + daily reminders — _push reminders ✅; email waits on a Resend account_ | Shared email provider (e.g. Resend) + a daily scheduler; per-user time zone; notification settings page. After REP-13.                                            |
| ~~L~~ ✅           | REP-27 Splits/folders + AI-generated splits + "add coach plan as workouts"                                   | Shipped.                                                                                                                                                          |
| ~~L–XL~~ ✅        | REP-16/17 Goals, targets & tracker page                                                                      | Shipped.                                                                                                                                                          |
| **L**              | REP-12 Staging + automated migrations                                                                        |                                                                                                                                                                   |
| ~~XL~~ ✅ (iPhone) | REP-26 Health imports                                                                                        | Apple Health (incl. RingConn) live on TestFlight. Left: Oura on-device check; Android only if wanted.                                                             |
| **XL / later**     | REP-28 Meals & macros                                                                                        | Needs design: AI photo logging, barcode scan, food database search — no manual macro entry.                                                                       |

**Recommended next build order:** ~~REP-13~~ ✅ → ~~REP-27~~ ✅ → ~~REP-16/17~~ ✅ → ~~REP-21 push~~ ✅ → ~~REP-3/5/6/7/9/10/11~~ ✅ → **REP-4 + email reminders** (needs a Resend account) → REP-8 CI. Small items (REP-9/10/7/11) can be slotted in between.

### Open questions for the next round

- **Challenge "tasks" (REP-24b):** what's a task? e.g. a daily checklist item ("drink 3L water", "stretch 10 min") that members tick off and earn points for? Or weekly targets ("4 workouts this week")?
- **Targets (REP-16/17):** should the AI build the plan for a target automatically, or suggest one you approve/edit?
- **Splits (REP-27):** should a split have a weekly schedule (Mon = Lower, Tue = Upper…) so Today shows "today's workout", or just be a folder you pick from?
- **Reminders (REP-21):** one reminder time for everyone (8 pm) or let each person pick a time (default 8 pm)? Should rest days (no workout planned) skip the reminder?
- **Accounts (REP-13):** sign-in methods stay email + password? (Sign in with Apple becomes possible with the Apple Developer account.)

## Product decisions — round 2

| Topic                               | Decision → spec                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Challenge daily tasks (REP-24b)** | During setup, ask **"Add daily tasks?"** with example chips (e.g. _Drink 3 L water_, _Stretch 10 min_, _Walk outside 20 min_, _8 hours of sleep_, _No added sugar_) plus a **write-in** option. **Max 3 tasks per challenge.** Members tick tasks off each day on the challenge page (and Today); completions show in the points breakdown. ("Complete a planned workout" is already covered by Group-plan challenges.) |
| **Targets (REP-16/17)**             | If the user gave a target when setting goals, the AI **uses it**. If not, the AI **discusses goals** with them; if there's still no target after that, the AI **suggests** one.                                                                                                                                                                                                                                         |
| **Splits (REP-27)**                 | A split has a weekly schedule, but it's a **rolling order**, not fixed weekdays: if a day is missed, that workout **moves to the next day**. Today shows **"Up next"** — the next workout in the split that hasn't been done this cycle.                                                                                                                                                                                |
| **Reminders (REP-21)**              | Default **8 pm**, each person can **pick their own time**; email and push each switchable.                                                                                                                                                                                                                                                                                                                              |
| **Sign-in (REP-13)**                | **Email + password** for now; add Sign in with Apple once the Apple Developer account exists.                                                                                                                                                                                                                                                                                                                           |

### Round 3 (2026-11-30)

- **Adding a friend to a challenge → an invite.** Members can only _invite_ a friend; the friend joins by tapping
  **Join challenge** on the invite card (Friends tab), which records their `challenge_sharing` consent. Nothing of
  theirs is shared until then; they can **Decline**. Joining by code also clears an open invite. The old
  "add directly" function is removed. (People added the old way before this change stay in; they can leave.)
- **A workout needs at least one completed working set.** _Finish workout_ / _Save workout_ stay disabled until a set
  is ticked; a past workout left without any set is discarded. The leaderboard ignores workouts with no completed
  sets and they aren't posted to challenge feeds.
- **Code-review fixes (same branch):** nudges only to challenge members, one an hour per person · challenges can't
  be edited after creation · invite codes limited to 10 wrong tries an hour · signing out turns off that phone's
  notifications · streaks follow each person's own day · members score from the day they joined · one workout in
  progress at a time (an empty one is dropped, one with sets is saved) · voice Undo only removes what it added,
  voice ignores workouts left open 6+ hours, understands "one-arm", "5k", meters, walked/rowed/biked · steps come
  back on a new phone · deleting a workout removes its feed posts · a past workout left with Back is still shared ·
  failed coach calls don't use up the daily allowance and voice parsing has its own · reminder emails escape
  workout names · "Up next" in reminders matches the app · the You tab warns when push reminders can't arrive.

### Round 4 (2026-11-30)

- **Priorities** (owner's list): gender in setup → tutorial → built-in challenges → drop/supersets → Progress page.
  Email (REP-4: verification, CAPTCHA, email reminders) moved to **later**.
- **Gender:** two options, **Female or Male** (owner's decision), optional — tap the selected one again to clear it.
  Asked in onboarding and You → Profile; the coach uses it.
- **Tutorial:** "How rep. works", 6 screens; offered on Today until seen, always in You → Help.
- **Built-in challenges:** rep.'s own versions of popular programs — _75-day discipline_ (strict: 2 workouts, a
  gallon of water, diet, 10 pages, progress photo), _75-day balance_ (sustainable), _30-day 10K steps_. Daily goals
  raised from 3 to 6 (still +2 points each). Each challenge shows a daily-goals tracker (a dot per day, perfect days,
  streak, hit rate). No branded program names.
- **Set types:** tap a set number to cycle working → warm-up (W) → drop (D) → to failure (F). Drop sets and sets to
  failure count toward volume and sets; drop sets aren't compared with last time. Exercises can be linked as
  supersets.
- **Progress page** ("as many visualizations as possible"): week/month comparison tiles, training calendar heatmap,
  streaks, workouts/volume/sets/session length per week, estimated-1RM curves per lift with PR markers, PRs per
  month, body-area mix, rep ranges, set types, "not trained lately", most-done exercises, weekday and time-of-day
  rhythm with best-feeling time, how workouts felt, steps with 7-day average and weekday averages, weight trend with
  weekly rate and distance to goal, waist/hips/body fat, all-time records. Every chart is tappable and can switch to a
  table of numbers. One period filter (4W/12W/6M/1Y) for everything below it.

### Still open

- **Task points:** how many points is one completed daily task worth? _(Proposal: 2 points per task per day — so 3 tasks = up to 6/day, less than a workout's 10.)_
- **Reminders on rest days:** with a rolling split there's no fixed rest day. _(Proposal: still remind at the chosen time if nothing's logged, with a one-tap "Rest day today" action that skips the reminder and keeps the streak fair.)_
