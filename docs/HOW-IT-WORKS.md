# How rep. works — the plain-English guide

## The big picture

rep. is made of **four pieces** that talk to each other:

| Piece                | What it is                            | Where it lives                      | What it does                                   |
| -------------------- | ------------------------------------- | ----------------------------------- | ---------------------------------------------- |
| **The app**          | What you see and tap                  | Render (as a website: **rep-app**)  | Logging workouts, charts, the look & feel      |
| **The coach server** | A small program running 24/7          | Render (**rep-coach**)              | Talks to the AI, sends notifications           |
| **The database**     | Online storage                        | Supabase                            | Accounts, friends, challenges, shared workouts |
| **The code**         | The instructions for all of the above | GitHub (**kellysabin1/FitnessApp**) | The master copy everything is built from       |

Think of GitHub as the **recipe book**, Render as the **kitchen** that cooks the recipes and serves them,
and Supabase as the **pantry** where shared stuff is stored.

## The programming languages

- **TypeScript** — almost everything. It's JavaScript (the language of the web) with extra safety checks
  that catch mistakes before the app runs. Both the app and the coach server are written in it.
- **SQL** — the language of databases. Used once, in `supabase/schema.sql`, to set up the tables
  (like spreadsheets) and the privacy rules.
- Small amounts of **HTML/CSS** (web page basics) and **JSON** (settings files).

## The main tools ("frameworks")

- **React Native + Expo** — lets one set of code become an **iPhone app _and_ a website**. Right now you
  use the website version; the same code becomes the real iPhone app later.
- **Expo Router** — handles moving between screens (each file in the `app/` folder is a screen).
- **Express** — a simple toolkit for building the coach server.
- **Claude (Anthropic)** — the AI behind the coach.
- **Supabase** — gives us the database, logins and privacy rules without running our own.

## Where things are "deployed" (put online)

- **Render** runs two things for you:
  - **rep-app** — the website version of rep. Free.
  - **rep-coach** — the coach server. Free plan (it naps after 15 minutes of no use, so the first request
    after a break is slow; $7/month removes that).
- **Supabase** hosts the database. Free plan.
- **Anthropic** charges for AI coach use from your prepaid credit (a few dollars a month for one person).

**How updates reach your phone:** when new code is saved to GitHub, Render notices and rebuilds
automatically (a few minutes). Close and reopen rep. to get it. The only exception: database changes
(`schema.sql`) have to be pasted into Supabase by hand.

## Where your data lives

- **On your phone:** everything you log is saved in the app itself, so it works offline. You don't need an
  account: without one, nothing you log leaves the phone (unless you use the AI coach, which needs an account).
  ⚠️ In the home-screen version, deleting the rep. icon deletes that copy.
- **In your account (Supabase), only if you make one:** your profile, workouts, body log, splits, targets and
  steps are backed up, so you can sign in on a new phone and get them back. Sleep, heart rate, HRV and the coach
  chat stay on the phone. New accounts confirm their email address by tapping a link first.
- **What friends can see:** only people in a challenge with you, and only your workouts and steps from
  _inside that challenge's dates_. Strangers see nothing. These rules live in the database itself, so
  they can't be bypassed from the app.

## The secrets (keep private)

| Secret                     | Where it's stored                                | Never...                                                 |
| -------------------------- | ------------------------------------------------ | -------------------------------------------------------- |
| Anthropic API key          | Render → rep-coach → Environment                 | ...paste it anywhere else                                |
| Coach password (APP_TOKEN) | Render → rep-coach → Environment, and in the app | ...post it publicly (anyone with it uses your AI credit) |
| Supabase secret key        | Render → rep-coach → Environment                 | ...share it with anyone                                  |

Safe to be public (and built into the app): the Supabase project URL and _publishable_ key, and the
rep-coach address.

## The accounts you now own

- **GitHub** — the code
- **Render** — hosting the app and coach
- **Supabase** — the database
- **Anthropic Console** — the AI (has your spend limit)
- **Apple Developer / App Store Connect** — the real iPhone app (TestFlight)
- **Expo (EAS)** — builds the iPhone app and sends over-the-air updates

## What's where in the code

```
app/          every screen (Today, Train, Progress, Friends, Coach, You, workouts, challenges…)
src/          shared building blocks: colours & fonts, data storage, charts, health connections,
              splits & targets logic (training.ts, splits.ts)
src/social/   accounts, friends, challenges, notifications
server/       the coach server (AI coach + notifications)
supabase/     database setup (schema.sql) and privacy tests (rls_test.sql)
assets/       icon, fonts, croc/tortoise/satin textures
public/       website extras (home-screen icon, notification helper)
```

## What's done vs. still to come

**Working now:** workout logging (live and after the fact), body & goals tracking, splits with a rolling
"Up next" (your own, ready-made, or built by the coach), targets with deadlines, pace tracking and a coach plan
on the Progress tab, daily workout reminders (push) with rest days, AI coach, accounts,
friends, challenges (any-workout or group-plan), leaderboards, feed, reactions, nudges, notifications.

**iPhone app (TestFlight):** the real iPhone app reads **Apple Health**, including **RingConn** data (steps use
whichever device counted the most that day). Oura sign-in is built but not tried on a phone yet. Still to do:
App Store release.

**Before inviting strangers / going public:** a privacy policy and terms (you handle health data),
licensed versions of any Pinterest images, and possibly paid hosting plans.

## Costs, alerts and monitoring

- **Anthropic spend (do this once):** console.anthropic.com → Settings → Limits → set a monthly spend
  limit (e.g. $20), and under Billing → Usage alerts add email alerts at 50% and 80%. Owner: Kelly.
- **Errors:** if the app or server hits an error, a scrubbed report (no emails, ids or numbers) lands in
  Supabase → Table editor → `error_events`, and you get a push notification (at most one an hour).
- **Downtime:** Supabase pings the coach server every 5 minutes. If it doesn't answer, it's logged in
  `error_events` (source `uptime`) and you get a push once it's back. Alerts go to the accounts listed in
  `app_secrets.owner_user_ids` (currently @kellyoreilly).
- **Tests:** `npm run lint`, `npm run typecheck`, `npm run e2e` (browser tests), `npm run test:db`
  (database security), `cd server && npm test` (error scrubbing).

## Privacy

Everything about what rep. stores, who can see it, consent, export and deletion is in
[`docs/PRIVACY.md`](PRIVACY.md). The in-app Privacy Policy and Terms live in `src/legal.ts`.
