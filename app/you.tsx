import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, Chip, Eyebrow, Field, H2, Icon, Italic, Row, Screen } from '@/src/components/ui';
import { appleHealthSupported, connectAppleHealth } from '@/src/health/appleHealth';
import { connectOura, OURA_CLIENT_ID } from '@/src/health/oura';
import { syncedAgo, syncHealth } from '@/src/health/sync';
import { socialEnabled } from '@/src/config';
import { pushState } from '@/src/social/push';
import { fmtReminderTime, loadReminders } from '@/src/social/reminders';
import { router } from 'expo-router';
import { checkCoachAccess, type CoachAccess, testCoachConnection } from '@/src/api';
import { GOAL_LABEL, useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { mmss, REST_CHOICES } from '@/src/workoutMath';

export default function You() {
  const s = useStore();
  const p = s.profile;
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [restOpen, setRestOpen] = useState(false);
  const [now] = useState(() => Date.now());
  // push reminders are on by default, but nothing arrives until this phone allows notifications
  const [pushMissing, setPushMissing] = useState(false);
  const [remindAt, setRemindAt] = useState<string | null>(null);
  const signedIn = !!useStore((s) => s.account?.username);
  useEffect(() => {
    if (!signedIn) return;
    Promise.all([loadReminders(), pushState()])
      .then(([r, p]) => {
        setRemindAt(r.push || r.email ? r.remindAt : '');
        setPushMissing(r.push && (p === 'off' || p === 'denied' || p === 'needs-home-screen'));
      })
      .catch(() => {});
  }, [signedIn]);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setMsg(null);
    try {
      const r = await fn();
      if (r) setMsg(r);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const name = p.name || s.account?.displayName || 'You';
  const level = [p.experience[0].toUpperCase() + p.experience.slice(1), `${p.daysPerWeek} days a week`, p.equipment.trim()]
    .filter(Boolean)
    .join(' · ');
  const goals = p.goals.map((g) => GOAL_LABEL[g].toLowerCase()).join(', ');
  const rt = s.restTimer ?? { on: true, sec: 120 };
  const chevron = <Icon name="chevron-forward" size={16} color={colors.textMuted} />;
  const healthOn = appleHealthSupported && s.appleHealthEnabled;

  return (
    <Screen padTop={false}>
      {/* You at a glance: opens Your set-up */}
      <Card tone="bone" onPress={() => router.push('/setup')} accessibilityLabel="See & edit your set-up">
        <Row gap={4} style={{ alignItems: 'center' }}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{name[0]?.toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.level}>{level}</Text>
            {goals ? <Text style={styles.goals}>Goals: {goals}</Text> : null}
          </View>
        </Row>
        <View style={styles.boneLine} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.seeEdit}>See & edit your set-up</Text>
          <Icon name="chevron-forward" size={16} color={colors.onBone} />
        </Row>
      </Card>

      <Group title="Connections">
        <ListRow
          first
          title="Apple Health"
          sub={
            appleHealthSupported
              ? healthOn
                ? `${syncedAgo(s.healthSyncedAt, now)} · steps, sleep, HRV, weight`
                : 'Steps, sleep, heart rate, HRV and weigh-ins'
              : 'Available in the iPhone app'
          }
          right={
            !appleHealthSupported ? null : healthOn ? (
              <Icon name="checkmark" size={18} color={colors.latte} />
            ) : (
              <Button
                small
                variant="ghost"
                title="Connect"
                loading={busy === 'ah'}
                onPress={() =>
                  run('ah', async () => {
                    const ok = await connectAppleHealth();
                    if (!ok) return 'Apple Health isn’t available on this device.';
                    s.set({ appleHealthEnabled: true });
                    await syncHealth(30);
                    return 'Apple Health connected';
                  })
                }
              />
            )
          }
        />
        <ListRow title="RingConn" sub="Syncs through Apple Health. In RingConn: Me → Apple Health → turn on all." />
        <ListRow
          title="Oura"
          sub={s.oura ? `${syncedAgo(s.healthSyncedAt, now)} · readiness, sleep, HRV, steps` : 'Not connected'}
          right={
            s.oura ? (
              <Button small variant="ghost" title="Disconnect" onPress={() => s.set({ oura: undefined })} />
            ) : (
              <Button
                small
                variant="ghost"
                title="Connect"
                loading={busy === 'oura'}
                disabled={!OURA_CLIENT_ID}
                onPress={() =>
                  run('oura', async () => {
                    s.set({ oura: await connectOura() });
                    await syncHealth(30);
                    return 'Oura connected';
                  })
                }
              />
            )
          }
        />
        {s.appleHealthEnabled || s.oura ? (
          <ListRow
            title="Sync now"
            sub={msg ?? 'Pull the last 30 days again'}
            onPress={() =>
              run('sync', async () => {
                const errs = await syncHealth(30);
                return errs.length ? errs.join('\n') : 'All synced';
              })
            }
            right={busy === 'sync' ? <Text style={styles.sub}>Syncing…</Text> : <Icon name="refresh" size={16} color={colors.textMuted} />}
          />
        ) : msg ? (
          <Body style={{ fontSize: 13, color: colors.latte, paddingVertical: space(2) }}>{msg}</Body>
        ) : null}
      </Group>

      <Group title="Settings">
        {socialEnabled() ? (
          <ListRow
            first
            title="Account"
            sub={s.account?.username ? `@${s.account.username} · backup, friends, sign out` : 'Create an account'}
            onPress={() => router.push('/account')}
            right={chevron}
          />
        ) : null}
        <ListRow
          first={!socialEnabled()}
          title="Workout reminders"
          sub={
            pushMissing
              ? 'Push is on, but this phone isn’t showing notifications yet. Tap to fix.'
              : remindAt === ''
                ? 'Off'
                : `${fmtReminderTime(remindAt ?? '20:00')} if you haven’t logged`
          }
          onPress={() => router.push('/reminders')}
          right={chevron}
        />
        <ListRow
          title="Units & step goal"
          sub={`${s.units === 'us' ? 'lb' : 'kg'} · ${p.stepGoal.toLocaleString()} steps`}
          onPress={() => router.push('/setup')}
          right={chevron}
        />
        <ListRow
          title="Rest timer between sets"
          sub={rt.on ? `${mmss(rt.sec)} after each set` : 'Off'}
          onPress={() => setRestOpen((v) => !v)}
          right={<Icon name={restOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />}
        />
        {restOpen ? (
          <Row gap={2} style={{ flexWrap: 'wrap', paddingBottom: space(3) }}>
            {REST_CHOICES.map((sec) => (
              <Chip
                key={sec}
                label={sec ? mmss(sec) : 'Off'}
                active={sec ? rt.on && rt.sec === sec : !rt.on}
                onPress={() => s.set({ restTimer: sec ? { on: true, sec } : { ...rt, on: false } })}
              />
            ))}
          </Row>
        ) : null}
        <ListRow
          title="What your coach remembers"
          sub={p.coachMemory?.length ? `${p.coachMemory.length} note${p.coachMemory.length === 1 ? '' : 's'}` : 'Nothing yet'}
          onPress={() => router.push('/coach-memory')}
          right={chevron}
        />
      </Group>

      <Group title="AI coach">
        <CoachSettings />
      </Group>

      <Group title="Help & privacy">
        <ListRow first title="How rep. works" onPress={() => router.push('/tutorial')} right={chevron} />
        <ListRow title="Privacy & your data" onPress={() => router.push('/your-data')} right={chevron} />
      </Group>

      <H2 style={{ textAlign: 'center', marginTop: space(8), color: colors.textFaint, fontSize: 18 }}>
        rep. <Italic style={{ color: colors.textFaint }}>v1</Italic>
      </H2>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: space(6), gap: space(2) }}>
      <Eyebrow>{title}</Eyebrow>
      <Card style={{ paddingVertical: space(1) }}>{children}</Card>
    </View>
  );
}

function ListRow({
  title,
  sub,
  right,
  onPress,
  first,
}: {
  title: string;
  sub?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  first?: boolean;
}) {
  const body = (
    <Row style={[{ paddingVertical: space(3.5), gap: space(3) }, !first && { borderTopWidth: 1, borderTopColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.connTitle}>{title}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      {right}
    </Row>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

const styles = {
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.card,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  avatarText: { fontFamily: fonts.display, fontSize: 30, color: colors.cream },
  name: { fontFamily: fonts.display, fontSize: 28, color: colors.onBone },
  level: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.onBoneMuted },
  goals: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 18, color: colors.onBone, marginTop: 2 },
  boneLine: { height: 1, backgroundColor: 'rgba(111,95,77,0.25)', marginVertical: space(4) },
  seeEdit: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onBone },
  sub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 2 },
  connTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream },
  connSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 2 },
};

/** Signed in: the coach uses your account. Signed out: legacy coach link + password. */
function CoachSettings() {
  const signedIn = useStore((st) => !!st.account?.username) && socialEnabled();
  return signedIn ? <AccountCoachStatus /> : <LegacyCoachSettings />;
}

function AccountCoachStatus() {
  const [access, setAccess] = useState<CoachAccess | 'checking'>('checking');
  useEffect(() => {
    checkCoachAccess().then(setAccess);
  }, []);
  const text =
    access === 'checking'
      ? 'Checking…'
      : access === 'enabled'
        ? 'On ✓ — the coach uses your rep. account. Nothing to set up.'
        : access === 'no_access'
          ? 'Not switched on for your account yet. Ask the person who shared rep. with you.'
          : access === 'signed_out'
            ? 'Your sign-in expired — sign in again.'
            : 'Can’t reach the coach right now. Check your internet.';
  return (
    <View style={{ gap: space(1), paddingVertical: space(3.5) }}>
      <Text style={styles.connTitle}>AI coach</Text>
      <Body muted style={{ fontSize: 13, color: access === 'enabled' ? colors.latte : colors.textMuted }}>
        {text}
      </Body>
    </View>
  );
}

/** Legacy: coach link + shared password, with an explicit Save & test. Being retired. */
function LegacyCoachSettings() {
  const server = useStore((st) => st.server);
  const status = useStore((st) => st.coachStatus);
  const set = useStore((st) => st.set);
  const [url, setUrl] = useState(server.url);
  const [token, setToken] = useState(server.token);
  const [checking, setChecking] = useState(false);
  const dirty = url.trim() !== server.url || token.trim() !== server.token;

  const save = async () => {
    const next = { url: url.trim(), token: token.trim() };
    set({ server: next, coachStatus: undefined });
    setChecking(true);
    const result = await testCoachConnection(next.url, next.token);
    set({ coachStatus: result });
    setChecking(false);
  };

  const looksLikeApiKey = token.trim().startsWith('sk-ant-');
  const message = looksLikeApiKey
    ? {
        text: 'That’s your Anthropic API key, not the coach password. Use the APP_TOKEN value from Render → rep-coach → Environment.',
        color: colors.sand,
      }
    : checking
      ? { text: 'Checking… this can take up to a minute if the coach was asleep.', color: colors.textMuted }
      : dirty
        ? null
        : status === 'ok'
          ? { text: 'Connected ✓ Your coach is ready.', color: colors.latte }
          : status === 'unauthorized'
            ? {
                text: 'Wrong coach password. Use the APP_TOKEN value from Render → rep-coach → Environment (not your Anthropic API key).',
                color: colors.sand,
              }
            : status === 'unreachable'
              ? {
                  text: 'Can’t reach the coach link. Check the link (it should start with https://) and your internet.',
                  color: colors.sand,
                }
              : null;

  return (
    <View style={{ gap: space(4), paddingVertical: space(3.5) }}>
      <Body muted style={{ fontSize: 13 }}>
        Easiest: create a rep. account under Settings — the coach then works with your sign-in. Or paste a coach link and password (the old
        way).
      </Body>
      <Field
        label="Coach link"
        value={url}
        onChangeText={setUrl}
        placeholder="https://rep-coach-xxxx.onrender.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <Field
        label="Coach password"
        value={token}
        onChangeText={setToken}
        placeholder="Coach password"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      <Button
        title={dirty || status !== 'ok' ? 'Save & test' : 'Test again'}
        icon={status === 'ok' && !dirty ? 'checkmark' : 'link-outline'}
        loading={checking}
        disabled={!url.trim() || !token.trim() || looksLikeApiKey}
        onPress={save}
      />
      {message ? <Body style={{ fontSize: 13, color: message.color }}>{message.text}</Body> : null}
    </View>
  );
}
