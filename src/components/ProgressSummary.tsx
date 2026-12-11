import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDays, prEvents, streaks, strengthSeries, totals, trackedLifts } from '../analytics';
import { finished, workoutsThisWeek } from '../stats';
import { GOAL_LABEL, todayKey, useStore } from '../store';
import { colors, fonts, radius, space } from '../theme';
import { fmtTargetValue, targetStatus, targetUnit } from '../training';
import { displayWeight, kgToLb, weightLabel } from '../units';
import { ProgressBar } from './TargetCard';
import { Card, Icon, Row } from './ui';

const PERIODS = [
  { key: 'week', label: 'This week', days: 7, vs: 'vs last week', this: 'this week' },
  { key: 'month', label: 'Month', days: 30, vs: 'vs last month', this: 'this month' },
  { key: 'year', label: 'Year', days: 365, vs: 'vs last year', this: 'this year' },
] as const;

const fmtDay = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Progress at a glance: your goals (bone), four tiles for the chosen period, and this week's consistency. */
export function ProgressSummary() {
  const workouts = useStore((s) => s.workouts);
  const health = useStore((s) => s.health);
  const body = useStore((s) => s.body);
  const targets = useStore((s) => s.targets);
  const profile = useStore((s) => s.profile);
  const units = useStore((s) => s.units);
  const hideWeight = useStore((s) => !!s.hideWeight);
  const set = useStore((s) => s.set);
  const [pi, setPi] = useState(0);
  const period = PERIODS[pi];
  const wl = weightLabel(units);
  const toUnits = (kg: number) => (units === 'us' ? kgToLb(kg) : kg);

  const d = useMemo(() => {
    const now = new Date();
    const from = addDays(now, -period.days);
    const prs = prEvents(workouts);
    const cur = totals(workouts, health, from, addDays(now, 1));
    const prev = totals(workouts, health, addDays(now, -2 * period.days), from);
    const fromKey = todayKey(from);
    const newBests = prs.filter((p) => p.date >= fromKey);
    const lift = trackedLifts(workouts)[0];
    const series = lift ? strengthSeries(workouts, lift) : [];
    const latest = series[series.length - 1];
    const before = [...series].reverse().find((x) => x.date < fromKey);
    const weights = [...body].filter((b) => b.weightKg != null).sort((a, b) => a.date.localeCompare(b.date));
    const w = weights[weights.length - 1];
    const wBefore = [...weights].reverse().find((b) => b.date < fromKey);
    return { cur, prev, newBests, lift, latest, liftGain: latest && before ? latest.e1rmKg - before.e1rmKg : undefined, w, wBefore };
  }, [workouts, health, body, period.days]);

  const active = targets.filter((t) => t.status === 'active');
  const ctx = { workouts, body, health };
  const weekDone = workoutsThisWeek(workouts);
  const perWeek = profile.daysPerWeek || 0;
  const streak = streaks(workouts, perWeek).currentWeeks;
  const stepsDelta =
    d.cur.avgSteps != null && d.prev.avgSteps ? Math.round(((d.cur.avgSteps - d.prev.avgSteps) / d.prev.avgSteps) * 100) : undefined;
  const arrow = (n: number) => (n >= 0 ? '▲' : '▼');

  return (
    <View style={{ gap: space(3), marginTop: space(4) }}>
      <Row gap={2}>
        {PERIODS.map((p, i) => (
          <Pressable
            key={p.key}
            onPress={() => setPi(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: pi === i }}
            style={[st.period, pi === i && st.periodOn]}
          >
            <Text style={[st.periodText, pi === i && { color: colors.cream }]}>{p.label}</Text>
          </Pressable>
        ))}
      </Row>

      <Card tone="bone" style={{ gap: space(3) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={st.boneLabel}>Your goals</Text>
          <Pressable onPress={() => router.push('/target-new')} hitSlop={10} accessibilityRole="button" accessibilityLabel="New target">
            <Text style={st.boneLabel}>+ Target</Text>
          </Pressable>
        </Row>
        {active.map((t) => {
          const s = targetStatus(t, ctx);
          const unit = targetUnit(t, units);
          return (
            <Pressable
              key={t.id}
              onPress={() => router.push({ pathname: '/target/[id]', params: { id: t.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${t.title}, ${Math.round(s.progress * 100)}%`}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={st.goalTitle} numberOfLines={1}>
                  {t.title}
                </Text>
                <Text style={st.goalValue}>
                  {`${fmtTargetValue(t, s.current, units)} of ${fmtTargetValue(t, t.targetValue, units)}${unit ? ` ${unit}` : ''}`}
                </Text>
              </Row>
              <ProgressBar progress={s.progress} expected={s.reached ? undefined : s.expected} />
              <Text style={st.goalSub}>
                {s.reached
                  ? `${Math.round(s.progress * 100)}% · reached`
                  : `${Math.round(s.progress * 100)}% · ${s.current == null ? 'needs a check-in' : s.onTrack ? 'on track' : 'behind pace'} for ${fmtDay(t.endDate)}`}
              </Text>
            </Pressable>
          );
        })}
        {!active.length
          ? (profile.goals.length ? profile.goals : [null]).map((g) => (
              <Pressable key={g ?? 'none'} onPress={() => router.push('/target-new')} accessibilityRole="button">
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={st.goalTitle}>{g ? GOAL_LABEL[g] : 'No goal yet'}</Text>
                  <Text style={[st.goalValue, { textDecorationLine: 'underline' }]}>Set a target</Text>
                </Row>
              </Pressable>
            ))
          : null}
      </Card>

      <View style={st.grid}>
        <Tile
          label="Steps a day"
          value={d.cur.avgSteps != null ? d.cur.avgSteps.toLocaleString() : '—'}
          sub={stepsDelta != null ? `${arrow(stepsDelta)} ${Math.abs(stepsDelta)}% ${period.vs}` : 'Connect Apple Health in Profile'}
        />
        <Tile
          label={d.lift ? `${d.lift} · est. max` : 'Strength'}
          value={d.latest ? `${displayWeight(d.latest.e1rmKg, units, 0)} ${wl}` : '—'}
          sub={
            d.liftGain != null && Math.abs(d.liftGain) > 0.2
              ? `${arrow(d.liftGain)} ${Math.round(Math.abs(toUnits(d.liftGain)))} ${wl} ${period.this}`
              : d.latest
                ? `Best set ${displayWeight(d.latest.topWeightKg, units)}×${d.latest.reps}`
                : 'Log a weighted lift'
          }
        />
        {hideWeight ? (
          <Tile label="Weight" value="Hidden" sub="You chose to hide it" link="Show weight" onLink={() => set({ hideWeight: false })} />
        ) : (
          <Tile
            label="Weight"
            value={d.w?.weightKg ? `${displayWeight(d.w.weightKg, units)} ${wl}` : '—'}
            sub={
              d.w?.weightKg && d.wBefore?.weightKg
                ? `${arrow(d.w.weightKg - d.wBefore.weightKg)} ${displayWeight(Math.abs(d.w.weightKg - d.wBefore.weightKg), units)} ${wl} ${period.this}`
                : d.w
                  ? `Logged ${fmtDay(d.w.date)}`
                  : undefined
            }
            link={d.w ? 'Hide' : 'Log weight'}
            onLink={() => (d.w ? set({ hideWeight: true }) : router.push('/log-body'))}
          />
        )}
        <Tile
          label="New bests"
          value={String(d.newBests.length)}
          sub={
            d.newBests.length
              ? [...new Set(d.newBests.map((b) => b.name))].slice(0, 2).join(', ')
              : finished(workouts).length
                ? 'Beat a set from last time'
                : 'Finish a workout to start'
          }
        />
      </View>

      <Card style={{ gap: space(2) }}>
        <Text style={st.tileLabel}>Consistency</Text>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={st.big}>{`${weekDone} of ${perWeek} workouts`}</Text>
          <Row gap={1.5}>
            {Array.from({ length: Math.min(7, Math.max(perWeek, weekDone)) }).map((_, i) => (
              <View key={i} style={[st.tick, i < weekDone && st.tickOn]}>
                {i < weekDone ? <Icon name="checkmark" size={12} color={colors.onBone} /> : null}
              </View>
            ))}
          </Row>
        </Row>
        <Text style={st.tileSub}>
          {[
            streak > 0 ? `${streak}-week streak` : '',
            weekDone >= perWeek ? 'Goal hit this week' : `${perWeek - weekDone} more to hit your goal`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Card>
    </View>
  );
}

function Tile({ label, value, sub, link, onLink }: { label: string; value: string; sub?: string; link?: string; onLink?: () => void }) {
  return (
    <View style={st.tile}>
      <Text style={st.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={st.big}>{value}</Text>
      {sub ? (
        <Text style={st.tileSub} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
      {link ? (
        <Pressable onPress={onLink} hitSlop={8} accessibilityRole="button" style={{ marginTop: space(1) }}>
          <Text style={[st.tileSub, { textDecorationLine: 'underline', color: colors.cream }]}>{link}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  period: {
    paddingHorizontal: space(4),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  periodOn: { backgroundColor: colors.burgundy, borderColor: colors.burgundy },
  periodText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.textMuted },
  boneLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted },
  goalTitle: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.onBone, marginRight: space(2) },
  goalValue: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.onBone },
  goalSub: { fontFamily: fonts.body, fontSize: 12, color: colors.onBoneMuted, marginTop: space(2) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    padding: space(4),
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tileLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  big: { fontFamily: fonts.bodyMedium, fontSize: 24, color: colors.cream, marginTop: space(1) },
  tileSub: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginTop: space(1) },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: colors.latte, borderColor: colors.latte },
});
