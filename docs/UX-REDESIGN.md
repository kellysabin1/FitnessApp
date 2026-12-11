# UX redesign (approved Dec 11, 2026)

Every change Kelly approved in the Dec 2026 UX study and mockups. Mockups live in the
project files under `ux-mockups/final/` (highest `-vN` of each screen is the approved one).
Tick items off as they ship. Phases are shipped as separate PRs.

## Standing rules

- Keep the original colours exactly. Page stays espresso. Each main screen gets **one bone card**
  (`#E8E0D2 → #CFC5B4`, espresso text). Challenge cards keep the original burgundy `#3A2120`.
- **No green** anywhere. Done states use bone. Raspberry/burgundy `#633A38` is the accent
  (primary actions, bests, progress bars, timers).
- **No croc, tortoise or stripe textures.** Plain espresso cards.
- Explanations are tap-to-open (info icon), never always shown. Keep UI copy minimal.
- Copy must push action; nothing that sounds like permission to skip (no “plenty of week left”).
- Workouts and rest days are **not tied to weekdays**. Splits are an ordered rotation;
  weekly progress is a count (“2 of 4 · 3 days left”).
- Gender options stay Female and Male only. Everyone must create an account.

## Phase 1 — Style and navigation

- [x] Contrast: raise `textFaint` to ≥4.5:1; tab labels 11 pt.
- [x] Five tabs: Today, Train, Progress, Friends, Coach. You → bone avatar (initial) at the top
      right of every main screen, opening Profile.
- [x] Remove croc/tortoise/satin/stripe textures; bone card tone added.
- [x] Today: bone health card (burgundy step ring), Readiness/HRV/Resting HR info icons
      (tap to open), challenge card (burgundy) only while in a challenge, with today's goals.
      Coach's note is a plain card with a brass ✦.
- [x] Accessibility labels on all icon-only buttons.

## Phase 2 — Train and workout logger

- [x] Train: bone “Up next” card; Create row (Workout / Split / Challenge); current challenge
      under it; “Picked for you” starters ranked by gender, goals, level and equipment, with a
      reason line, duration and Edit.
- [x] Logger: LAST column on every set row; Finish button (raspberry) with delete in a “•••” menu;
      done rows = faded bone tint + solid bone tick; “▲ +5 lb vs last time” raspberry badge;
      plate math naming the bar (“45 lb bar + 45 & 10 lb plates each side”).
- [x] Optional rest timer: per-exercise “⏱ Rest 2:00 · On” chip (change time / turn off), global
      setting (Profile → Rest timer between sets), bone timer card with −15s/+15s/Skip/Turn off and next-set preview; raspberry bar.
- [x] Workout finished: bone summary (time, sets, lb lifted, new bests), mood 1–5 with words
      (Rough · Meh · Solid · Strong · Best), note, “Share with friends” (off by default),
      challenge points earned, raspberry Save.
- [x] Split page: “2 of 4 this week” history dots, bone Up next with length/last done/Start,
      compact list (tap a row to reorder with arrows; no drag library in the app yet) (Done / Up next / Then), Share link.
- [x] New split: bone coach-built card prefilled from set-up (days, note), “Picked for you”
      ready-mades with reasons, small Friend's code / Build your own cards.
- [x] Exercise picker: muscle filter chips, “Last 150×8” and equipment per row, bone tray with
      raspberry Add, “Create your own exercise” link.
- [x] Log a past workout: When first (Today/Yesterday/Pick), start + length, split's next workout
      preselected as bone card, then Recent / Starter / Blank rows.

## Phase 3 — Progress, targets, quick log

- [x] Progress: bone “Your goals” card with progress bars per goal/target; consistency lower;
      default view with “See all”.
- [x] Target page: bone “128 of 135 lb · On track” with raspberry bar and due date; trend with
      target and pace lines; “This week, do this” + Add to next workout + Check in.
- [x] Quick log sheet: Weight / Steps / Measurements; big number with ±0.2; bone goal card with
      7-day average; date/time auto.

## Phase 4 — Friends, challenges, coach

- [x] Friends: burgundy challenge card (members, leader); bone invite-link card (Copy link,
      Messages, Instagram); Activity feed of shared workouts with outline-heart like (never
      “Cheer”). Feed only shows workouts a friend chose to share.
      Built as Share link (share sheet) + Messages; the share sheet covers Instagram. Needs schema
      v13 (`friend_posts`, `friend_likes`) applied to the live Supabase project.
- [x] Add friends: invite link, search by name or @username, challenge code row. Contacts on rep. is deferred: it
      needs a native contacts module, which can't ship over the air.
- [x] Challenge page: burgundy header with 75-day progress bar, Invite link, today's goals
      checklist inside the header; bone leaderboard with per-person stat line, tap row for points
      breakdown (Workouts / Steps / Streaks / Daily tasks / Total), “what moves you up” line;
      Nudge as a text link (no emoji); Scoring behind info icon.
- [x] New challenge (from Train): built-in cards, Just me / With friends, Name, What counts,
      Length, Points for, bone summary with dates/points, raspberry “Create & invite friends”.
- [x] Coach: bone weekly checklist (workouts in order, not days, “3 days left to finish all 4”),
      injury safety note, chat on main screen with inline “Remember this?”, quick-ask chips,
      raspberry send.
- [x] Coach memory: bone add box; notes grouped Body / Schedule / Likes & dislikes with source.

## Phase 5 — Profile, onboarding, sign-up, settings

- [x] Profile (from avatar): bone card (name, level, days, equipment, goals) → “See & edit your
      set-up”; Connections (“Synced 4 min ago”), Settings, Help & privacy groups.
- [x] Your set-up: every onboarding answer grouped Goals (bone) / Training / Body / Daily, each
      row editable inline; “Start the full set-up over” link.
- [x] Sign up: Continue with Apple + email; both consent boxes kept separate; raspberry Create
      account; Sign in link. Built without Continue with Apple for now: it needs the native
      expo-apple-authentication module (new TestFlight build) and an Apple provider set up in
      Supabase.
- [x] Onboarding: 4 steps (Welcome/name, Goals, Body, Training + step goal), “Step N of 4”,
      optional fields labelled, no “why we ask” text, side-by-side body fields, bone “4 quick
      steps” card on step 1.
- [x] Reminders: bone card with time + “Edit time” (inline hour/minute picker, no native module) + real message preview; This
      week count; Push / Email switches (no Challenge nudges switch: there is no
      setting for it yet); “Mark rest day” only while the weekly
      count is still reachable.
- [x] Tutorial: 4 visual one-sentence cards, Skip at top, raspberry Next.
- [x] Privacy & your data: bone “body stats are never shared” + Download; What you share switches;
      Agreements rows; quiet Delete my account link (same confirmation).
