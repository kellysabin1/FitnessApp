import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Body,
  Button,
  Card,
  Chip,
  Display,
  Divider,
  Eyebrow,
  Field,
  H2,
  Icon,
  IconName,
  Italic,
  Row,
  Screen,
  SectionHeader,
} from '@/src/components/ui';
import { appleHealthSupported, connectAppleHealth } from '@/src/health/appleHealth';
import { connectOura, OURA_CLIENT_ID } from '@/src/health/oura';
import { syncHealth } from '@/src/health/sync';
import { socialEnabled } from '@/src/config';
import { pushState } from '@/src/social/push';
import { loadReminders } from '@/src/social/reminders';
import { router } from 'expo-router';
import { checkCoachAccess, type CoachAccess, testCoachConnection } from '@/src/api';
import { Experience, Goal, GOAL_LABEL, SEX_OPTIONS, useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { cmToFtIn, ftInToCm, inputToKg, kgToInput, weightLabel } from '@/src/units';

export default function You() {
  const s = useStore();
  const p = s.profile;
  const u = s.units;
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // push reminders are on by default, but nothing arrives until this phone allows notifications
  const [pushMissing, setPushMissing] = useState(false);
  const signedIn = !!useStore((s) => s.account?.username);
  useEffect(() => {
    if (!signedIn) return;
    Promise.all([loadReminders(), pushState()])
      .then(([r, p]) => setPushMissing(r.push && (p === 'off' || p === 'denied' || p === 'needs-home-screen')))
      .catch(() => {});
  }, [signedIn]);
  const h = p.heightCm ? cmToFtIn(p.heightCm) : undefined;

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

  const toggleGoal = (g: Goal) => s.updateProfile({ goals: p.goals.includes(g) ? p.goals.filter((x) => x !== g) : [...p.goals, g] });

  return (
    <Screen>
      <Eyebrow>You</Eyebrow>
      <Display style={{ marginTop: space(2) }}>
        Your <Italic>profile.</Italic>
      </Display>

      {socialEnabled() ? (
        <Card tone="croc" style={{ marginTop: space(6) }} onPress={() => router.push('/account')}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Eyebrow color={colors.latte}>Account</Eyebrow>
              <Text style={styles.connTitle}>
                {s.account?.username ? `@${s.account.username}` : s.account ? 'Finish your profile' : 'Create an account'}
              </Text>
              <Text style={styles.connSub}>
                {s.account
                  ? 'Friends, challenges and cloud backup'
                  : 'Optional. Back up your workouts, and use the AI coach, Oura, reminders and challenges'}
              </Text>
            </View>
            <Icon name="chevron-forward" color={colors.textMuted} />
          </Row>
        </Card>
      ) : null}

      <SectionHeader title="Help" />
      <Card onPress={() => router.push('/tutorial')}>
        <Connection
          icon="book-outline"
          tint={colors.latte}
          title="How rep. works"
          sub="A quick walkthrough of logging, splits, progress, challenges and the coach."
          action={<Icon name="chevron-forward" size={18} color={colors.textMuted} />}
        />
      </Card>

      <SectionHeader title="Privacy" />
      <Card onPress={() => router.push('/your-data')}>
        <Connection
          icon="shield-checkmark-outline"
          tint={colors.latte}
          title="Privacy & your data"
          sub="Download everything, see what you’ve agreed to, turn off the AI coach, or delete your account."
          action={<Icon name="chevron-forward" size={18} color={colors.textMuted} />}
        />
      </Card>

      <SectionHeader title="Reminders" />
      <Card onPress={() => router.push('/reminders')}>
        <Connection
          icon="notifications-outline"
          tint={colors.latte}
          title="Workout reminders"
          sub={
            pushMissing
              ? 'Push reminders are on, but this phone isn’t set up to show notifications yet — tap to fix.'
              : 'A nudge at your chosen time if you haven’t logged a workout yet. Rest days skip it.'
          }
          action={<Icon name="chevron-forward" size={18} color={colors.textMuted} />}
        />
      </Card>

      {/* Coach first — it's the one thing that needs setting up */}
      <SectionHeader title="Coach" />
      <CoachSettings />
      <Card onPress={() => router.push('/coach-memory')}>
        <Connection
          icon="bookmark-outline"
          tint={colors.latte}
          title="What your coach remembers"
          sub={
            s.profile.coachMemory?.length
              ? `${s.profile.coachMemory.length} saved — preferences, injuries, equipment and schedule. Tap to edit.`
              : 'Tell your coach about injuries, equipment, schedule and what you like or don’t.'
          }
          action={<Icon name="chevron-forward" size={18} color={colors.textMuted} />}
        />
      </Card>

      {/* Connections */}
      <SectionHeader title="Connections" />
      <Card style={{ gap: space(1) }}>
        <Connection
          icon="heart"
          tint={colors.sand}
          title="Apple Health"
          sub={
            appleHealthSupported
              ? s.appleHealthEnabled
                ? 'Connected · steps, sleep, heart rate, HRV, weight'
                : 'Steps, sleep, heart rate, HRV and weigh-ins'
              : 'Available in the iPhone app'
          }
          action={
            appleHealthSupported ? (
              s.appleHealthEnabled ? (
                <Text style={styles.on}>On</Text>
              ) : (
                <Button
                  small
                  title="Connect"
                  loading={busy === 'ah'}
                  onPress={() =>
                    run('ah', async () => {
                      const ok = await connectAppleHealth();
                      if (!ok) return 'Apple Health isn’t available on this device.';
                      s.set({ appleHealthEnabled: true });
                      await syncHealth(30);
                      return 'Apple Health connected ✨';
                    })
                  }
                />
              )
            ) : null
          }
        />
        <Divider />
        <Connection
          icon="radio-button-on"
          tint={colors.latte}
          title="RingConn"
          sub="Syncs through Apple Health. In the RingConn app: Me → Apple Health → turn on all categories."
        />
        <Divider />
        <Connection
          icon="ellipse-outline"
          tint={colors.cream}
          title="Oura"
          sub={s.oura ? 'Connected · readiness, sleep score, HRV, steps' : 'Readiness, sleep score, HRV and steps'}
          action={
            s.oura ? (
              <Button small variant="ghost" title="Disconnect" onPress={() => s.set({ oura: undefined })} />
            ) : (
              <Button
                small
                title="Connect"
                loading={busy === 'oura'}
                disabled={!OURA_CLIENT_ID}
                onPress={() =>
                  run('oura', async () => {
                    // Oura's sign-in goes through rep.'s server (it holds the Oura secret), which needs an account
                    if (socialEnabled() && !signedIn && !s.server.url.trim()) {
                      return 'Connecting Oura goes through rep.’s server, so it needs a free rep. account. Make one in You → Account, then connect.';
                    }
                    s.set({ oura: await connectOura() });
                    await syncHealth(30);
                    return 'Oura connected ✨';
                  })
                }
              />
            )
          }
        />
        {(s.appleHealthEnabled || s.oura) && (
          <Button
            small
            variant="secondary"
            icon="refresh"
            title="Sync now"
            loading={busy === 'sync'}
            style={{ marginTop: space(4) }}
            onPress={() =>
              run('sync', async () => {
                const errs = await syncHealth(30);
                return errs.length ? errs.join('\n') : 'All synced ✓';
              })
            }
          />
        )}
        {msg ? <Body style={{ marginTop: space(3), fontSize: 13, color: colors.latte }}>{msg}</Body> : null}
      </Card>

      {/* Profile */}
      <SectionHeader title="Profile" />
      <Card style={{ gap: space(4) }}>
        <Field label="Name" value={p.name} onChangeText={(name) => s.updateProfile({ name })} />
        <View style={{ gap: space(2) }}>
          <Text style={styles.label}>Gender (optional — helps your coach tailor workouts)</Text>
          <Row gap={2} style={{ flexWrap: 'wrap' }}>
            {SEX_OPTIONS.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                active={p.sex === o.value}
                onPress={() => s.updateProfile({ sex: p.sex === o.value ? undefined : o.value })}
              />
            ))}
          </Row>
        </View>
        <View style={{ gap: space(2) }}>
          <Text style={styles.label}>Units</Text>
          <Row gap={2}>
            <Chip label="lb · ft/in" active={u === 'us'} onPress={() => s.set({ units: 'us' })} />
            <Chip label="kg · cm" active={u === 'metric'} onPress={() => s.set({ units: 'metric' })} />
          </Row>
        </View>
        {u === 'us' ? (
          <Row>
            <NumField
              label="Height"
              suffix="ft"
              value={h ? String(h.ft) : ''}
              onCommit={(v) => s.updateProfile({ heightCm: ftInToCm(parseInt(v) || 0, h?.inch ?? 0) })}
            />
            <NumField
              label=" "
              suffix="in"
              value={h ? String(h.inch) : ''}
              onCommit={(v) => s.updateProfile({ heightCm: ftInToCm(h?.ft ?? 0, parseInt(v) || 0) })}
            />
          </Row>
        ) : (
          <NumField
            label="Height"
            suffix="cm"
            value={p.heightCm ? String(Math.round(p.heightCm)) : ''}
            onCommit={(v) => s.updateProfile({ heightCm: parseFloat(v) || undefined })}
          />
        )}
        <NumField
          label="Goal weight"
          suffix={weightLabel(u)}
          value={kgToInput(p.goalWeightKg, u)}
          onCommit={(v) => s.updateProfile({ goalWeightKg: inputToKg(v, u) })}
        />
        <NumField
          label="Daily step goal"
          suffix="steps"
          value={String(p.stepGoal)}
          onCommit={(v) => s.updateProfile({ stepGoal: parseInt(v) || p.stepGoal })}
        />
      </Card>

      <SectionHeader title="Goals & training" />
      <Card style={{ gap: space(4) }}>
        <Row gap={2} style={{ flexWrap: 'wrap' }}>
          {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => (
            <Chip key={g} label={GOAL_LABEL[g]} active={p.goals.includes(g)} onPress={() => toggleGoal(g)} />
          ))}
        </Row>
        <Divider />
        <Text style={styles.label}>Experience</Text>
        <Row gap={2}>
          {(['beginner', 'intermediate', 'advanced'] as Experience[]).map((e) => (
            <Chip
              key={e}
              label={e[0].toUpperCase() + e.slice(1)}
              active={p.experience === e}
              onPress={() => s.updateProfile({ experience: e })}
            />
          ))}
        </Row>
        <Text style={styles.label}>Days per week</Text>
        <Row gap={2}>
          {[2, 3, 4, 5, 6].map((d) => (
            <Chip key={d} label={String(d)} active={p.daysPerWeek === d} onPress={() => s.updateProfile({ daysPerWeek: d })} />
          ))}
        </Row>
        <Field label="Equipment" value={p.equipment} onChangeText={(equipment) => s.updateProfile({ equipment })} />
        <Field label="Injuries & preferences" value={p.notes} onChangeText={(notes) => s.updateProfile({ notes })} multiline />
      </Card>

      <H2 style={{ textAlign: 'center', marginTop: space(8), color: colors.textFaint, fontSize: 18 }}>
        rep. <Italic style={{ color: colors.textFaint }}>v1</Italic>
      </H2>
    </Screen>
  );
}

function Connection({
  icon,
  tint,
  title,
  sub,
  action,
}: {
  icon: IconName;
  tint: string;
  title: string;
  sub: string;
  action?: React.ReactNode;
}) {
  return (
    <Row style={{ paddingVertical: space(1) }}>
      <View style={styles.connIcon}>
        <Icon name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.connTitle}>{title}</Text>
        <Text style={styles.connSub}>{sub}</Text>
      </View>
      {action}
    </Row>
  );
}

/** Field that only commits on blur, so partially typed numbers don't get mangled. */
function NumField({ label, suffix, value, onCommit }: { label: string; suffix?: string; value: string; onCommit: (v: string) => void }) {
  const [t, setT] = useState(value);
  const [focused, setFocused] = useState(false);
  return (
    <Field
      style={{ flex: 1 }}
      label={label}
      suffix={suffix}
      value={focused ? t : value}
      onFocus={() => {
        setT(value);
        setFocused(true);
      }}
      onChangeText={setT}
      onBlur={() => {
        setFocused(false);
        onCommit(t);
      }}
      keyboardType="decimal-pad"
    />
  );
}

const styles = {
  label: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 },
  on: { fontFamily: fonts.bodyBold, color: colors.latte, fontSize: 13 },
  connIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.bgRaised,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  connTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream },
  connSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 2 },
};

/** Signed in: the coach uses your account. No account: explain it needs one (legacy coach link + password still possible). */
function CoachSettings() {
  const signedIn = useStore((st) => !!st.account?.username) && socialEnabled();
  const hasLegacy = useStore((st) => !!st.server.url.trim());
  const [legacy, setLegacy] = useState(false);
  if (signedIn) return <AccountCoachStatus />;
  if (!socialEnabled() || hasLegacy || legacy) return <LegacyCoachSettings />;
  return (
    <Card style={{ gap: space(3) }}>
      <Body muted style={{ fontSize: 13 }}>
        The AI coach runs through rep.’s server, so it needs a free rep. account. Everything already on this phone comes with you.
      </Body>
      <Button small title="Create an account or sign in" onPress={() => router.push('/account')} />
      <Button small variant="ghost" title="I have a coach password instead" onPress={() => setLegacy(true)} />
    </Card>
  );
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
    <Card style={{ gap: space(2) }}>
      <Text style={styles.connTitle}>AI coach</Text>
      <Body muted style={{ fontSize: 13, color: access === 'enabled' ? colors.latte : colors.textMuted }}>
        {text}
      </Body>
    </Card>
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
    <Card style={{ gap: space(4) }}>
      <Body muted style={{ fontSize: 13 }}>
        Easiest: create a rep. account above — the coach then works with your sign-in. Or paste a coach link and password (the old way).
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
    </Card>
  );
}
