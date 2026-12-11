// Test stand-in for everything rep. talks to over the network: Supabase (auth + REST + RPCs) and the
// rep-coach server. Deterministic, in-memory, and reset between tests via GET /__reset.
// Never used in production. Usage: node e2e/support/mock-server.mjs [port]
import { Buffer } from 'node:buffer';
import http from 'node:http';

const PORT = Number(process.argv[2] ?? 5998);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

let db;
/** A JWT-shaped (unsigned) access token: supabase-js reads its expiry when a confirmation link sets the session. */
const jwt = (sub) => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
};
function fresh() {
  return {
    users: {
      // an existing account with data "in the cloud"
      kelly: { id: 'uA', email: 'kelly@example.com', password: 'secret123', token: 'tok-kelly' },
      // a user with a real-format id, for server tests that go through supabase-js admin calls
      tess: { id: '00000000-0000-4000-8000-0000000000aa', email: 'tess@example.com', password: 'secret123', token: 'tok-tess' },
    },
    profiles: { uA: { id: 'uA', username: 'kelly', display_name: 'Kelly', consented_at: '2026-11-01T00:00:00.000Z', consent_version: 1 } },
    userData: {
      uA: {
        user_id: 'uA',
        profile: {
          name: 'Kelly R',
          goals: ['recomp'],
          experience: 'intermediate',
          daysPerWeek: 4,
          stepGoal: 9000,
          equipment: 'Full gym',
          notes: '',
        },
        settings: { units: 'us' },
        custom_exercises: [{ name: 'Banded Walk', kind: 'bodyweight', category: 'strength', muscle: 'Strength', custom: true }],
        splits: [],
        targets: [],
        updated_at: '2026-11-10T10:00:00.000Z',
      },
    },
    body: {
      uA: [
        {
          id: 'b1',
          day: '2026-11-10',
          weight_kg: 64.5,
          body_fat_pct: null,
          waist_cm: null,
          hips_cm: null,
          updated_at: '2026-11-10T10:00:00.000Z',
        },
      ],
    },
    workouts: {},
    // steps already in the account (restored on a new phone)
    steps: { uA: [{ day: today(), steps: 6543, source: 'manual' }] },
    reminders: {},
    // the existing account already agreed to the terms and to health data being stored
    consents: [
      { user_id: 'uA', kind: 'terms_privacy', version: 1, granted: true, context: null, at: '2026-11-01T00:00:00.000Z' },
      { user_id: 'uA', kind: 'health_data', version: 1, granted: true, context: null, at: '2026-11-01T00:00:00.000Z' },
    ],
    joined: [],
    // a friend's shared split, ready to copy
    sharedSplits: {
      FRND42: {
        code: 'FRND42',
        owner: 'uF',
        split_id: 'fs1',
        split: {
          name: 'Glute builder',
          workouts: [
            {
              title: 'Lower A',
              focus: 'glutes',
              exercises: [
                { name: 'Hip Thrust', sets: 4 },
                { name: 'Romanian Deadlift', sets: 3 },
              ],
            },
          ],
        },
      },
    },
    checks: [],
    // challenge invites: ones kelly sent (challenge page) and ones waiting for her (Friends tab)
    invites: [],
    myInvites: [
      {
        challenge_id: 'c2',
        name: 'Step it up',
        starts_on: today(),
        ends_on: '2099-01-01',
        mode: 'any',
        description: null,
        invited_by: 'uB',
        invited_by_username: 'bestie',
        invited_by_name: 'Bestie',
        created_at: '2026-11-29T10:00:00.000Z',
      },
    ],
    accepted: [],
    // friends feed: Bestie shared one workout; Kelly's own shares land here too
    friendPosts: [
      {
        id: 501,
        user_id: 'uB',
        workout_id: 'wb1',
        payload: { title: 'Leg day', duration_min: 52, sets: 14, exercises: ['Hip Thrust', 'Romanian Deadlift'] },
        created_at: '2026-12-10T18:00:00.000Z',
        who: { id: 'uB', username: 'bestie', display_name: 'Bestie' },
        friend_likes: [],
      },
    ],
    friendships: [
      {
        requester: 'uA',
        addressee: 'uB',
        status: 'accepted',
        req: { id: 'uA', username: 'kelly', display_name: 'Kelly' },
        add: { id: 'uB', username: 'bestie', display_name: 'Bestie' },
      },
    ],
    deleted: [],
    errors: [],
    log: [],
    nextUser: 1,
  };
}
db = fresh();

const challenge = () => ({
  id: 'c1',
  name: 'November lift club',
  created_by: 'uA',
  starts_on: today(),
  ends_on: '2099-01-01',
  invite_code: 'ABC123',
  score_workouts: true,
  score_steps: true,
  score_streaks: true,
  score_plan: true,
  step_goal: 8000,
  mode: 'any',
  description: 'Lift together, keep it fun.',
  plan: [],
  tasks: ['Drink 3 L water', 'Stretch 10 min'],
});

const NO_ROW = { code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows' };

http
  .createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        return res.end();
      }
      const send = (code, obj) => {
        res.writeHead(code, { 'Content-Type': 'application/json', ...cors });
        res.end(obj === undefined ? '' : JSON.stringify(obj));
      };
      const url = new URL(req.url, 'http://x');
      const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
      const me = Object.values(db.users).find((u) => u.token === tok);
      let body = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        return send(400, { message: 'bad json' });
      }
      const single = (req.headers.accept || '').includes('vnd.pgrst.object');
      const eq = (k) => (url.searchParams.get(k) || '').replace(/^eq\./, '');
      const one = (row) => (single ? (row ? send(200, row) : send(406, NO_ROW)) : send(200, row ? [row] : []));
      const first = (b) => (Array.isArray(b) ? b[0] : b);
      const session = (u) => ({
        access_token: u.token,
        refresh_token: 'r-' + u.id,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: u.id, email: u.email, aud: 'authenticated' },
      });

      // ── test controls
      if (url.pathname === '/__reset') {
        db = fresh();
        return send(200, { ok: true });
      }
      if (url.pathname === '/__state') return send(200, db);
      // "tap the link in the confirmation email": confirms the account and returns where the link lands
      if (url.pathname === '/__confirm') {
        const u = Object.values(db.users).find((x) => x.email === url.searchParams.get('email'));
        if (!u) return send(404, { error: 'no such user' });
        u.confirmed = true;
        return send(200, {
          link: `/auth-callback#access_token=${u.token}&refresh_token=r-${u.id}&expires_in=3600&token_type=bearer&type=signup`,
        });
      }

      // ── rep-coach server stand-ins
      if (url.pathname === '/reminders/status') return send(200, { push: true, email: false });
      if (url.pathname === '/push/public-key') return send(503, { error: 'Notifications not configured' });
      if (url.pathname === '/push/invite') return send(200, { sent: 0 });
      if (url.pathname === '/coach/access') return send(200, { enabled: !!me, limits: { chats: 30, plans: 5 } });
      if (url.pathname === '/errors') {
        db.errors.push(body);
        return send(204);
      }
      if (url.pathname === '/account/delete') {
        if (!me) return send(401, { error: 'Sign in again' });
        if (body?.password !== me.password) return send(403, { error: 'That password isn’t right.' });
        db.deleted.push(me.id);
        delete db.profiles[me.id];
        delete db.userData[me.id];
        delete db.body[me.id];
        delete db.reminders[me.id];
        db.consents = db.consents.filter((c) => c.user_id !== me.id);
        for (const k of Object.keys(db.users)) if (db.users[k].id === me.id) delete db.users[k];
        return send(200, { deleted: true });
      }

      // ── auth
      if (url.pathname === '/auth/v1/signup') {
        const id = 'uN' + db.nextUser++;
        // emails starting "confirm" behave like a project with "Confirm email" on: no session until the link is tapped
        const needsConfirm = /^confirm/.test(body.email);
        const u = { id, email: body.email, password: body.password, token: needsConfirm ? jwt(id) : 'tok-' + id, confirmed: !needsConfirm };
        db.users[id] = u;
        db.log.push({ op: 'signup', email: u.email, redirectTo: url.searchParams.get('redirect_to') });
        if (needsConfirm)
          return send(200, { id, email: u.email, aud: 'authenticated', identities: [{ id }], confirmation_sent_at: new Date() });
        return send(200, session(u));
      }
      if (url.pathname === '/auth/v1/resend') {
        db.log.push({ op: 'resend', email: body?.email });
        return send(200, {});
      }
      if (url.pathname === '/auth/v1/token') {
        const u = Object.values(db.users).find((x) => x.email === body?.email && x.password === body?.password);
        if (u && u.confirmed === false) return send(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
        return u
          ? send(200, session(u))
          : send(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      }
      if (url.pathname === '/auth/v1/user')
        return me ? send(200, { id: me.id, email: me.email, aud: 'authenticated' }) : send(401, { msg: 'invalid JWT' });
      if (url.pathname === '/auth/v1/logout') return send(204);
      // service-role admin calls (used by rep-coach tests)
      if (url.pathname.startsWith('/auth/v1/admin/users/') && req.method === 'GET') {
        const u = Object.values(db.users).find((x) => x.id === url.pathname.split('/').pop());
        return u ? send(200, { id: u.id, email: u.email, aud: 'authenticated' }) : send(404, { msg: 'User not found' });
      }
      if (url.pathname.startsWith('/auth/v1/admin/users/') && req.method === 'DELETE') {
        const id = url.pathname.split('/').pop();
        db.deleted.push(id);
        for (const k of Object.keys(db.users)) if (db.users[k].id === id) delete db.users[k];
        return send(200, {});
      }

      // ── REST
      const table = url.pathname.replace('/rest/v1/', '');
      if (req.method !== 'GET' && !url.pathname.startsWith('/rest/v1/rpc/'))
        db.log.push({ op: req.method, table, rows: Array.isArray(body) ? body.length : body ? 1 : 0, sample: first(body) });

      if (table === 'profiles') {
        if (req.method === 'POST' || req.method === 'PATCH') {
          const r = first(body);
          const id = r.id ?? eq('id');
          db.profiles[id] = { ...(db.profiles[id] ?? {}), ...r, id };
          return send(201);
        }
        const id = eq('id');
        const row = db.profiles[id];
        if (url.searchParams.get('select')?.includes('coach_enabled')) return send(200, { coach_enabled: id === 'uA' });
        return one(row);
      }
      if (table === 'user_data') {
        if (req.method === 'POST') {
          const r = first(body);
          db.userData[r.user_id] = r;
          return send(201);
        }
        return one(db.userData[eq('user_id')]);
      }
      if (table === 'body_entries') {
        if (req.method === 'POST' || req.method === 'DELETE') return send(201);
        return send(200, db.body[eq('user_id')] ?? []);
      }
      if (table === 'workouts') {
        if (req.method === 'POST') {
          for (const r of Array.isArray(body) ? body : [body]) (db.workouts[r.user_id] ??= {})[r.id] = r;
          return send(201);
        }
        if (req.method === 'DELETE') return send(204);
        return send(200, Object.values(db.workouts[eq('user_id')] ?? {}));
      }
      if (table === 'friendships' && req.method === 'GET') return send(200, db.friendships);
      if (table === 'daily_steps' && req.method === 'GET') return send(200, db.steps[eq('user_id')] ?? []);
      if (table === 'challenge_invites') {
        if (req.method === 'DELETE') {
          db.myInvites = db.myInvites.filter((i) => i.challenge_id !== eq('challenge_id'));
          return send(204);
        }
        return send(
          200,
          db.invites.filter((i) => i.challenge_id === eq('challenge_id')).map((i) => ({ user_id: i.user_id })),
        );
      }
      if (url.pathname === '/rest/v1/rpc/invite_friend_to_challenge') {
        db.invites.push({ challenge_id: body.p_challenge, user_id: body.p_friend });
        return send(204);
      }
      if (url.pathname === '/rest/v1/rpc/my_challenge_invites') return send(200, db.myInvites);
      if (url.pathname === '/rest/v1/rpc/accept_challenge_invite') {
        db.accepted.push(body.p_challenge);
        db.myInvites = db.myInvites.filter((i) => i.challenge_id !== body.p_challenge);
        return send(200, body.p_challenge);
      }
      if (table === 'friend_posts') {
        if (req.method === 'POST') {
          for (const r of Array.isArray(body) ? body : [body]) {
            db.friendPosts = db.friendPosts.filter((x) => !(x.user_id === r.user_id && x.workout_id === r.workout_id));
            db.friendPosts.unshift({ id: 600 + db.friendPosts.length, created_at: new Date().toISOString(), friend_likes: [], ...r });
          }
          return send(201);
        }
        if (req.method === 'DELETE') {
          db.friendPosts = db.friendPosts.filter((x) => x.workout_id !== eq('workout_id'));
          return send(204);
        }
        return send(200, db.friendPosts);
      }
      if (table === 'friend_likes') {
        const post = db.friendPosts.find((x) => String(x.id) === (req.method === 'POST' ? String(first(body).post_id) : eq('post_id')));
        if (post && req.method === 'POST') post.friend_likes.push({ user_id: first(body).user_id });
        if (post && req.method === 'DELETE') post.friend_likes = post.friend_likes.filter((l) => l.user_id !== eq('user_id'));
        return send(201);
      }
      if (['daily_steps', 'activity', 'friendships', 'push_subscriptions', 'challenge_members', 'reactions'].includes(table)) {
        return req.method === 'GET' ? send(200, []) : send(201);
      }
      if (table === 'challenges') return single ? send(200, challenge()) : send(200, [challenge()]);
      if (table === 'task_checks') {
        if (req.method === 'POST') {
          db.checks.push(first(body));
          return send(201);
        }
        if (req.method === 'DELETE') {
          const i = db.checks.findIndex((c) => String(c.task_index) === eq('task_index'));
          if (i >= 0) db.checks.splice(i, 1);
          return send(204);
        }
        return send(
          200,
          db.checks
            .filter((c) => c.user_id === eq('user_id') && (!url.searchParams.get('day') || c.day === eq('day')))
            .map((c) => ({ day: c.day, task_index: c.task_index })),
        );
      }
      if (table === 'consents') {
        if (req.method === 'POST') {
          for (const r of Array.isArray(body) ? body : [body])
            db.consents.push({ granted: true, context: null, ...r, at: new Date().toISOString() });
          return send(201);
        }
        let rows = db.consents.filter((c) => c.user_id === eq('user_id') && (!url.searchParams.get('kind') || c.kind === eq('kind')));
        if ((url.searchParams.get('order') || '').includes('desc')) rows = [...rows].reverse();
        if (url.searchParams.get('limit')) rows = rows.slice(0, +url.searchParams.get('limit'));
        return single ? (rows[0] ? send(200, rows[0]) : send(406, NO_ROW)) : send(200, rows);
      }
      if (url.pathname === '/rest/v1/rpc/share_split') {
        if (!me) return send(401, { message: 'Sign in first' });
        const existing = Object.values(db.sharedSplits).find((x) => x.owner === me.id && x.split_id === body.p_split_id);
        const code = existing?.code ?? 'K7P2QD';
        db.sharedSplits[code] = { code, owner: me.id, split_id: body.p_split_id, split: body.p_split };
        return send(200, code);
      }
      if (url.pathname === '/rest/v1/rpc/get_shared_split') {
        const row = db.sharedSplits[String(body?.p_code ?? '').toUpperCase()];
        return send(200, row ? [{ split: row.split, shared_by: row.owner === 'uA' ? 'kelly' : 'friend' }] : []);
      }
      if (table === 'shared_splits' && req.method === 'DELETE') {
        for (const [k, v] of Object.entries(db.sharedSplits))
          if (v.owner === eq('owner') && v.split_id === eq('split_id')) delete db.sharedSplits[k];
        return send(204);
      }
      if (url.pathname === '/rest/v1/rpc/delete_account_data') return send(204);
      if (url.pathname === '/rest/v1/rpc/bump_coach_usage') return send(200, 1);
      if (table === 'error_events') {
        if (req.method === 'POST') db.errors.push(first(body));
        return req.method === 'GET' ? send(200, []) : send(201);
      }
      if (table === 'app_secrets') return single ? send(406, NO_ROW) : send(200, []);
      if (url.pathname === '/rest/v1/rpc/join_challenge') {
        db.joined.push(body?.p_code);
        // like the real function: a wrong code returns null instead of an error
        return send(200, String(body?.p_code).trim().toUpperCase() === 'ZZZZZZ' ? null : 'c1');
      }
      if (table === 'reminder_settings') {
        if (req.method !== 'GET') {
          const r = first(body);
          db.reminders[r.user_id] = {
            ...(db.reminders[r.user_id] ?? { push: true, email: false, remind_at: '20:00:00', rest_day: null }),
            ...r,
          };
          return send(201);
        }
        return one(db.reminders[eq('user_id')]);
      }
      if (url.pathname === '/rest/v1/rpc/challenge_leaderboard') {
        const n = db.checks.length;
        return send(200, [
          {
            user_id: 'uA',
            username: 'kelly',
            display_name: 'Kelly',
            workouts: 0,
            steps: 0,
            streak_days: 0,
            plan_done: 0,
            current_streak: 0,
            points: n * 2,
            pts_workouts: 0,
            pts_steps: 0,
            pts_streaks: 0,
            pts_plan: 0,
            goal_days: 0,
            tasks_done: n,
            pts_tasks: n * 2,
          },
        ]);
      }
      send(404, { message: 'mock: unknown ' + req.method + ' ' + url.pathname });
    });
  })
  .listen(PORT, () => console.log(`rep. mock backend on ${PORT}`));
