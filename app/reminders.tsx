import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Body, Button, Card, Chip, Row, Screen } from '@/src/components/ui';
import { enablePush, pushState, type PushState } from '@/src/social/push';
import {
  DEFAULT_REMINDERS,
  fmtReminderTime,
  loadReminders,
  type ReminderSettings,
  reminderStatus,
  saveReminders,
  setRestDay,
} from '@/src/social/reminders';
import { canRestToday, daysLeftInWeek, workoutsThisWeek } from '@/src/stats';
import { todayKey, useStore } from '@/src/store';
import { upNext } from '@/src/training';
import { colors, fonts, radius, space } from '@/src/theme';

const PUSH_HELP: Record<PushState, string> = {
  on: 'On for this phone',
  off: 'Not turned on for this phone yet',
  denied: 'Blocked in iPhone Settings → Notifications → rep.',
  'needs-home-screen': 'Add rep. to your Home Screen first (Share → Add to Home Screen)',
  unsupported: 'This browser can’t show notifications',
};

const HOURS = [5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4];
const MINUTES = [0, 15, 30, 45];

export default function Reminders() {
  const restDay = useStore((s) => s.restDay);
  const workouts = useStore((s) => s.workouts);
  const perWeek = useStore((s) => s.profile.daysPerWeek);
  const split = useStore((s) => s.splits?.find((x) => x.id === s.activeSplitId));
  const [r, setR] = useState<ReminderSettings | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [emailReady, setEmailReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    loadReminders()
      .then(setR)
      .catch((e) => {
        setR(DEFAULT_REMINDERS);
        setErr((e as Error).message);
      });
    pushState()
      .then(setPush)
      .catch(() => setPush('unsupported'));
    reminderStatus().then((s) => setEmailReady(s.email));
  }, []);

  const update = async (patch: Partial<ReminderSettings>) => {
    if (!r) return;
    const prev = r;
    setR({ ...r, ...patch });
    setErr(null);
    try {
      await saveReminders(patch);
    } catch (e) {
      setR(prev);
      setErr((e as Error).message);
    }
  };

  if (!r) {
    return (
      <Screen padTop={false}>
        <ActivityIndicator color={colors.latte} />
      </Screen>
    );
  }

  const restToday = restDay === todayKey();
  const done = workoutsThisWeek(workouts);
  const left = daysLeftInWeek();
  const next = split ? upNext(split, workouts)?.workout.title : undefined;
  const preview =
    done >= perWeek
      ? `You’ve hit ${perWeek} this week. Keep the streak going with one more.`
      : `${next ? `${next} is up next. ` : ''}You’re ${done} of ${perWeek} this week, so get it done tonight.`;

  const [hh, mm] = r.remindAt.split(':').map(Number);
  const pm = hh >= 12;
  const h12 = hh % 12 || 12;
  const setTime = (h: number, m: number, isPm: boolean) => {
    const h24 = (h % 12) + (isPm ? 12 : 0);
    update({ remindAt: `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}` });
  };

  return (
    <Screen padTop={false} contentStyle={{ gap: space(3), paddingBottom: space(16) }}>
      <Card tone="bone" style={{ gap: space(3) }}>
        <Text style={styles.boneSmall}>If you haven’t logged a workout by</Text>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.time} accessibilityLabel="Reminder time">
            {fmtReminderTime(r.remindAt)}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setEditing((v) => !v)} style={styles.editBtn}>
            <Text style={styles.editBtnText}>{editing ? 'Done' : 'Edit time'}</Text>
          </Pressable>
        </Row>
        {editing ? (
          <View style={{ gap: space(2) }}>
            <Row gap={1.5} style={{ flexWrap: 'wrap' }}>
              {HOURS.map((h) => (
                <Chip key={h} label={String(h)} active={h12 === h} onPress={() => setTime(h, mm, pm)} />
              ))}
            </Row>
            <Row gap={1.5} style={{ flexWrap: 'wrap' }}>
              {MINUTES.map((m) => (
                <Chip key={m} label={`:${String(m).padStart(2, '0')}`} active={mm === m} onPress={() => setTime(h12, m, pm)} />
              ))}
              <Chip label="AM" active={!pm} onPress={() => setTime(h12, mm, false)} />
              <Chip label="PM" active={pm} onPress={() => setTime(h12, mm, true)} />
            </Row>
          </View>
        ) : (
          <View style={styles.preview}>
            <Text style={styles.previewText}>“{preview}”</Text>
          </View>
        )}
      </Card>

      <Card style={{ gap: space(3) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.title}>This week</Text>
          <Text style={styles.sub}>
            {Math.min(done, perWeek)} of {perWeek} · {left} day{left === 1 ? '' : 's'} left
          </Text>
        </Row>
        <Row gap={1.5}>
          {Array.from({ length: Math.max(perWeek, 1) }).map((_, i) => (
            <View key={i} style={[styles.bar, i < done && { backgroundColor: colors.latte }]} />
          ))}
        </Row>
      </Card>

      <Card style={{ paddingVertical: space(1) }}>
        <Toggle first title="Push" sub={push ? PUSH_HELP[push] : undefined} value={r.push} onChange={(v) => update({ push: v })} />
        {r.push && push === 'off' ? (
          <Button
            small
            variant="secondary"
            icon="notifications-outline"
            title="Turn on for this phone"
            loading={busy}
            style={{ marginBottom: space(3) }}
            onPress={async () => {
              setBusy(true);
              setErr(null);
              try {
                await enablePush();
                setPush(await pushState());
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : null}
        <Toggle
          title="Email"
          sub={emailReady ? 'Same time, to your sign-in email' : 'Email reminders are coming soon — push works now.'}
          value={r.email && emailReady}
          disabled={!emailReady}
          onChange={(email) => update({ email })}
        />
      </Card>

      {restToday ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={styles.title}>Rest day today</Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setRestDay(false).catch((e) => setErr((e as Error).message))}>
              <Text style={styles.link}>Undo</Text>
            </Pressable>
          </Row>
        </Card>
      ) : canRestToday(done, perWeek) ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={styles.title}>Resting today?</Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setRestDay(true).catch((e) => setErr((e as Error).message))}>
              <Text style={styles.link}>Mark rest day</Text>
            </Pressable>
          </Row>
        </Card>
      ) : null}

      {err ? <Body style={{ color: colors.sand, fontSize: 13 }}>{err}</Body> : null}
    </Screen>
  );
}

function Toggle({
  title,
  sub,
  value,
  onChange,
  disabled,
  first,
}: {
  title: string;
  sub?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  first?: boolean;
}) {
  return (
    <Row style={[{ justifyContent: 'space-between', paddingVertical: space(3.5), gap: space(3) }, !first && styles.line]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, disabled && { color: colors.textMuted }]}>{title}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ false: colors.bgRaised, true: colors.burgundy }}
        thumbColor={colors.cream}
        {...({ activeThumbColor: colors.cream } as object)}
      />
    </Row>
  );
}

const styles = StyleSheet.create({
  boneSmall: { fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted },
  time: { fontFamily: fonts.display, fontSize: 44, color: colors.onBone },
  editBtn: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: space(4), paddingVertical: space(2.5) },
  editBtnText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream },
  preview: { backgroundColor: 'rgba(111,95,77,0.12)', borderRadius: radius.md, padding: space(3) },
  previewText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.onBone },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream },
  sub: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.bgRaised },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  link: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream, textDecorationLine: 'underline' },
});
