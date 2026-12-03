# Handoff: working on rep. as Claude

Everything a new Claude Code session needs to keep building **rep.** exactly the way it has been built so
far. Read this first, then `docs/ARCHITECTURE.md`, `docs/BACKLOG.md` and `docs/PRIVACY.md`.

_Last updated: 2026-11-30 (after the code review fixes: challenge invites, "a workout needs a set", commit `80626f0`)._

---

## 0. How to start a session that can do everything (no new permissions needed)

Start the new Claude Code session on the web/app with:

- **Repository:** `kellysabin1/FitnessApp` (branch `main`)
- **`main` is protected (owner's decision, 2026-12-02):** no direct pushes. Work on a branch, open a PR, and the
  owner merges once all CI checks are green. Render and over-the-air updates only ever ship what's on `main`.
- **Environment:** **FitnessApp** (not "Default")

That environment already has everything the work needs:

| Need                                                         | How it's covered                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read/write the code, push to GitHub                          | The session's GitHub access to `kellysabin1/FitnessApp`                                                                                                                                                                                                                     |
| Change the live database (migrations, checks, auth settings) | A **network secret** on the FitnessApp environment injects the owner's Supabase personal access token into requests to `api.supabase.com`. Send `Authorization: Bearer placeholder` — the proxy swaps in the real token. **Never ask the owner for the token or print it.** |
| Install packages                                             | Package registries are allowed; the environment's setup script runs `npm ci` in the app and `server/`                                                                                                                                                                       |
| Deploy                                                       | Nothing to do: Render auto-deploys both services from `main` on every push                                                                                                                                                                                                  |

**Not reachable from the cloud session (and never needed so far):** the Render dashboard/API, `*.onrender.com`
(blocked by the network policy — test against local servers instead), `docs.expo.dev`, `privacy.anthropic.com`,
the Anthropic Console. The live app's exact `rep-app` URL is unknown to Claude (CORS and Supabase redirect
lists accept `https://rep-app*.onrender.com`).

### Secrets — rules

- The Anthropic API key and `SUPABASE_SERVICE_ROLE_KEY` live **only** in Render (`rep-coach` env). Never ask
  for them in chat; never commit them.
- Supabase URL `https://kkhpfyxrestlohjvpcit.supabase.co` and the **publishable** key in `src/config.ts` are
  public by design (security is row-level security).
- If a credential is ever needed for a new host, use the `request_credential` tool, not chat.

---

## 1. The owner and how to work with her

- **Kelly O'Reilly**, junior software/IT specialist acting as PM. The operator named in the legal docs; her
  account is **@kellyoreilly** (owner of alerts: `app_secrets.owner_user_ids`). Friends using the app: @ctoreilly, @brian.
- She wants **step-by-step instructions** for anything she must do herself (she's on a Mac too old for Xcode).
- **Tone:** friendly but firm, hold her accountable (homework lists). Productivity/logistics/tech → tone of a
  paid assistant; "girly"/friend topics → warmer, girlier friendly tone.
- She often says "you do it" — do everything Claude can do; only hand her what truly needs her (accounts,
  dashboards Claude can't reach, legal sign-off).
- Her personal email is private: don't send it to outside services. (She explicitly chose it as the public
  privacy contact in `src/config.ts` — that's the only approved use.)
- Never write a model name in commits/PRs/code. End commits with the attribution lines your session's system
  reminder gives you.

## 2. The product

**rep.** (always lowercase with a period) — a workout tracker with a moody, editorial look, used as a
**PWA** (home-screen web app) on iPhone. Calm & confident, gender-neutral voice ("men use it too"); no
"that girl" copy, no tone picker.

**Look:** palette Bone `#E8E0D2` (primary accent), Espresso `#2B211C`, Burnt Olive `#6B6947` (done/success),
Oxide `#633A38` (burgundy accent), Muted Brass `#A58A61` (PR numbers only — she dislikes gold/yellow);
taupe/walnut neutrals. Croc / tortoise / satin textures (generated in code, `assets/textures`), a line-heart
mark, Cormorant Garamond display + DM Sans body, spaced serif-caps eyebrows. App icon: italic bone "r" with a
small line heart on espresso, optically centred.

**Features today:** accounts required (email + password, 8+ chars) with full cloud sync · workout logging
live / after the fact, warm-up sets, "last time" + beat markers · exercise library + custom exercises ·
splits with rolling "Up next" (own / ready-made / AI-built) · targets with timeframes, pace, check-ins and
an AI plan (Progress tab) · body log (private) · steps · AI coach (Claude) with chat, weekly plan, AI splits,
target plans · friends, challenges (any-workout or group-plan, custom length, up to 3 daily tasks at +2 pts),
leaderboards, feed, nudges, Web Push · daily workout reminders (8 pm default, rest-day button) · consent
screens, Privacy & your data (export JSON, delete account) · voice-to-text mics on word fields · **log a set
by voice** ("squats, 5 reps at 60 lb" → starts/uses the workout).

**Product decisions to respect** (details in `docs/BACKLOG.md` "Product decisions" rounds 1–2): body stats
always private; challenge members see workouts/steps only for challenge dates; comparisons use weight & reps
only; unilateral exercises are logged as the exercise only; splits are a rolling order (a missed day just
waits); targets: use the target she gave, else discuss goals, else suggest one; meals later, no manual macro
entry; reminders email+push each toggleable; AI coach is invite-only (`profiles.coach_enabled`).

## 3. Stack & layout

- **App:** Expo SDK 58 / React Native 0.88 / React 19.3, TypeScript, **Expo Router** (typed routes; files in
  `app/`), react-native-web PWA (`public/index.html`, `manifest.json`, `sw.js`), Zustand persisted to
  AsyncStorage (key `rep-store-v1`), react-native-svg charts, Ionicons.
- **Server** (`server/`, Render service **rep-coach**, `https://rep-coach.onrender.com`): Express 5 on Node 22,
  TS → ESM (imports end in `.js`), Zod, `@anthropic-ai/sdk` (`beta.messages.parse` + `betaZodOutputFormat`,
  model from `COACH_MODEL`, server-side fallback beta), web-push, Supabase service-role client.
- **Database:** Supabase Postgres + Auth. `supabase/schema.sql` is **idempotent and is the migration** (v1–v11
  appended in order). `supabase/jobs.sql` = pg_cron jobs (reminders every 15 min, uptime every 5 min,
  retention daily). RLS on every table.
- **Web app** (Render static site **rep-app**): `npx expo export --platform web` → `dist/`, security headers
  in `render.yaml` (strict CSP — add new outside hosts to `connect-src`).
- Key folders: `app/` screens · `src/` logic (`store.ts`, `training.ts`, `splits.ts`, `coach.ts`, `consent.ts`,
  `legal.ts`, `voice*.ts`, `social/*`) · `server/src/` (`index.ts` coach routes, `push.ts`, `reminders.ts`,
  `monitoring.ts`, `account.ts`, `limits.ts`) · `supabase/` · `e2e/` · `docs/`.

## 4. Everyday commands

```bash
npm run lint            # ESLint (expo config) — must be zero errors
npm run typecheck       # app + server + e2e
npx prettier --check .  # formatting (npm run format to fix)
npm run e2e             # Playwright: builds the web app, runs ~50 specs vs a mock backend
npm run test:db         # throwaway local Postgres: upgrade from previous schema + 60+ RLS checks
(cd server && npm test) # error-scrubbing unit tests
```

Run lint, typecheck and the relevant tests before every commit. `AGENTS.md` rules apply (Expo Router,
`npx expo install` for packages — use `EXPO_OFFLINE=1 npx expo install …` because Expo's API is blocked here).

## 5. Changing the live database

Apply `schema.sql` (and `jobs.sql` if it changed) through the Supabase Management API — **before** pushing
app code that depends on new columns:

```bash
python3 -c 'import json;print(json.dumps({"query":open("supabase/schema.sql").read()}))' \
 | curl -sS -X POST https://api.supabase.com/v1/projects/kkhpfyxrestlohjvpcit/database/query \
   -H "Authorization: Bearer placeholder" -H "Content-Type: application/json" --data-binary @-
```

Always: (1) read-only snapshot first (row counts, columns), (2) run `npm run test:db` locally, (3) apply,
(4) verify columns/RLS/privileges and that counts are unchanged. Auth settings: `PATCH
/v1/projects/kkhpfyxrestlohjvpcit/config/auth`. (The logs/analytics endpoints don't work.) Grant AI-coach access
by setting `profiles.coach_enabled = true` for a username.

## 6. Testing setup & gotchas

- `e2e/support/mock-server.mjs` stands in for Supabase **and** rep-coach (port 5998, reset per test). Add any
  new table/RPC/route there. Account "kelly" (id `uA`, password `secret123`) has terms + health consent;
  "tess" has a real UUID for server admin calls.
- `e2e/support/fixtures.ts`: `seed(state, path)` puts a signed-in user's data on the phone; `store()` reads it.
  The account's consent record wins over seeded phone state (tests click "Allow the AI coach").
- Modals keep the screen behind them mounted (hidden): use `.filter({ visible: true })` or wait for the new
  screen's text before acting.
- The test web server applies `render.yaml`'s headers; any CSP violation fails the test.
- Dev server: always restart with `-c` after big changes (stale bundles). Typed routes regenerate when
  `npx expo start` runs — new `router.push('/x')` paths error in tsc until then.
- Server against the mock: `SUPABASE_URL=http://127.0.0.1:5998 SUPABASE_SERVICE_ROLE_KEY=fake
ANTHROPIC_API_KEY=x npx tsx src/index.ts` — AI routes reaching "invalid Anthropic API key" means they work.
- Prettier ignores `*.yaml` on purpose (the test server parses `render.yaml` headers line-by-line).

## 7. Privacy & legal guardrails (don't regress these)

- Health data needs consent: core consent gates the app; `ai_coach` consent gates every `/coach/*` call in the
  app **and** server; challenge sharing needs an explicit Join tap. Consent log is append-only.
- Any new data collected, new place data is sent, or new outside service → update `src/legal.ts`,
  `docs/PRIVACY.md` (inventory + sub-processors) and, if material, bump the version in `src/consent.ts`
  (+ `AI_CONSENT_VERSION` in the server) so people are asked again.
- AI requests send the minimum (voice parse sends only the sentence + exercise names).
- Error reports go through `scrub()` — never log request bodies or health values.
- `docs/LEGAL-REVIEW.md` is the compliance review (WA MHMDA etc.); a licensed attorney still needs to sign off
  before a public launch. `docs/INCIDENT-RESPONSE.md` for breaches.

## 8. Where things stand / what's next

Done: REP-1–3, 5–7, 9–11, 13–25 (see `docs/BACKLOG.md`), splits/targets, reminders (push), voice logging, and the
2026-11-30 code review (BACKLOG "Product decisions → Round 3"): friends are **invited** to challenges (never added),
a workout needs **at least one ticked working set** to finish/score, plus the privacy/bug/UX fixes listed there.
On that day 12 existing workouts whose sets had numbers but no ticks were backfilled as done (owner's decision);
from then on unticked sets don't count.

Note: if this session starts on the "Default" environment, Supabase's API is unreachable — move it to
**FitnessApp** (`switch_environment`) before touching the live database.

Next, in the owner's agreed order (2026-11-30, see BACKLOG "Round 4"): gender, tutorial, built-in challenges,
drop/supersets and the data-heavy Progress page are **done**. Remaining from her list:

1. ~~**REP-29** coach remembers preferences~~ ✅, then **REP-30** coach suggests improvements from full workout history
   (owner's coach wish list, 2026-12-02).
2. ~~**REP-8** CI~~ ✅ `.github/workflows/ci.yml` runs on every PR and push to `main`; check it's green before merging.
3. Later: **REP-4** email verification + CAPTCHA + email reminders (needs a free **Resend** account — owner signs up;
   `RESEND_API_KEY` + `REMINDER_FROM` in Render `rep-coach` env; sending is already built in `server/src/reminders.ts`),
   REP-12 staging, REP-26 Apple Health import ($99 Apple Developer account + native build), REP-28 meals, REP-22 meal
   reminders. Built-in challenges can grow (owner: "we can build on this").

Open owner to-dos (remind her): lawyer review before public launch; consider an LLC; tonight's checks of
voice logging and reminders on her iPhone (does the mic appear in the home-screen app?).
