import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Bars, LineChart } from '@/src/components/charts';
import { ChartCard, Columns, compact, DeltaTile, HBars, Heatmap, SplitBar, Trend } from '@/src/components/insights';
import { Body, Button, Card, Chip, Display, Empty, Eyebrow, Icon, Italic, Row, Screen, SectionHeader } from '@/src/components/ui';
import { TargetCard } from '@/src/components/TargetCard';
import {
  addDays,
  bodyTrend,
  lifetime,
  neglected,
  pctChange,
  prEvents,
  rhythm,
  stepsByWeekday,
  stepsSeries,
  streaks,
  strengthSeries,
  totals,
  trackedLifts,
  trainingMix,
  weekly,
  workoutsByDay,
} from '@/src/analytics';
import { finished, lastNDates, latestBody, workoutVolumeKg } from '@/src/stats';
import { healthForDate, todayKey, useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { displayWeight, kgToLb, weightLabel } from '@/src/units';
import { TopBar } from '@/src/components/ProfileAvatar';
import { ProgressSummary } from '@/src/components/ProgressSummary';

const RANGES = [
  { label: '4W', days: 28 },
  { label: '12W', days: 84 },
  { label: '6M', days: 182 },
  { label: '1Y', days: 365 },
] as const;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtDate = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function Progress() {
  const s = useStore();
  const { width } = useWindowDimensions();
  const [rangeIdx, setRangeIdx] = useState(1);
  const [compareBy, setCompareBy] = useState<'week' | 'month'>('week');
  const [lift, setLift] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const range = RANGES[rangeIdx];
  const u = s.units;
  const wl = weightLabel(u);
  const chartW = Math.min(width, 560) - space(20);
  const w = (kg: number) => (u === 'us' ? kgToLb(kg) : kg);
  const fmtW = (kg: number) => `${compact(w(kg))} ${wl}`;
  const weeksN = Math.max(4, Math.round(range.days / 7));
  const from = useMemo(() => addDays(new Date(), -range.days), [range.days]);

  const a = useMemo(() => {
    const prs = prEvents(s.workouts);
    const prDates = prs.map((p) => p.date);
    const span = compareBy === 'week' ? 7 : 30;
    const now = new Date();
    const cur = totals(s.workouts, s.health, addDays(now, -span), addDays(now, 1), prDates);
    const prev = totals(s.workouts, s.health, addDays(now, -2 * span), addDays(now, -span), prDates);
    return {
      prs,
      cur,
      prev,
      weeks: weekly(s.workouts, s.health, weeksN),
      byDay: workoutsByDay(s.workouts),
      streak: streaks(s.workouts, s.profile.daysPerWeek),
      rhythm: rhythm(s.workouts, from),
      mix: trainingMix(s.workouts, from),
      gaps: neglected(s.workouts),
      lifts: trackedLifts(s.workouts),
      life: lifetime(s.workouts),
      steps: stepsSeries(s.health, Math.min(range.days, 180)),
      stepsWd: stepsByWeekday(s.health, Math.max(28, range.days)),
      weight: bodyTrend(s.body, 'weightKg', range.days),
      waist: bodyTrend(s.body, 'waistCm', range.days),
      hips: bodyTrend(s.body, 'hipsCm', range.days),
      fat: bodyTrend(s.body, 'bodyFatPct', range.days),
    };
  }, [s.workouts, s.health, s.body, s.profile.daysPerWeek, compareBy, weeksN, from, range.days]);

  const hasWorkouts = finished(s.workouts).length > 0;
  const fromKey = todayKey(from);
  const activeInRange = Object.keys(a.byDay).filter((d) => d > fromKey).length;
  const heatWeeks = Math.min(weeksN, 26);
  const volByDay = useMemo(() => {
    const out: Record<string, number> = {};
    for (const x of finished(s.workouts)) {
      const k = todayKey(new Date(x.startedAt));
      out[k] = (out[k] ?? 0) + workoutVolumeKg(x) + 1; // +1 so cardio-only days still show
    }
    return out;
  }, [s.workouts]);
  const activeTargets = s.targets.filter((t) => t.status === 'active');
  const pastTargets = s.targets.filter((t) => t.status !== 'active');
  const stepGoal = s.profile.stepGoal;
  const goalWeight = s.profile.goalWeightKg;
  const weekLabel = (wk: string) => fmtDate(wk);

  // strength chart
  const chosenLift = lift && a.lifts.includes(lift) ? lift : a.lifts[0];
  const liftSeries = useMemo(
    () => (chosenLift ? strengthSeries(s.workouts, chosenLift).filter((x) => x.date > todayKey(from)) : []),
    [s.workouts, chosenLift, from],
  );
  const liftPrDays = new Set(a.prs.filter((p) => p.name === chosenLift).map((p) => p.date));
  const liftChange = liftSeries.length >= 2 ? pctChange(liftSeries[liftSeries.length - 1].e1rmKg, liftSeries[0].e1rmKg) : undefined;

  // PRs per month (last 12 months)
  const prMonths = Array.from({ length: 12 }).map((_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (11 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const n = a.prs.filter((p) => p.date.startsWith(key)).length;
    return {
      label: d.toLocaleDateString(undefined, { month: 'narrow' }),
      value: n,
      tip: `${d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} · ${plural(n, 'new best')}`,
      pr: n > 0,
    };
  });

  // steps
  const stepPts = a.steps.filter((x) => x.steps != null);
  const stepDaysHit = stepPts.filter((x) => (x.steps ?? 0) >= stepGoal).length;
  const bestStepDay = stepPts.reduce<(typeof stepPts)[number] | undefined>(
    (b, x) => (!b || (x.steps ?? 0) > (b.steps ?? 0) ? x : b),
    undefined,
  );

  // recovery (kept from before)
  const dates = lastNDates(14);
  const sleep = dates.map((d) => ({ label: d.slice(8), value: healthForDate(s.health, d).sleepHours ?? 0 }));
  const hrv = dates
    .map((d) => ({ label: d.slice(5), value: healthForDate(s.health, d).hrvMs }))
    .filter((p): p is { label: string; value: number } => p.value != null);
  const hasRecovery = sleep.some((x) => x.value) || hrv.length > 1;

  const measurements = [...s.body].reverse().slice(0, 8);
  const bf = latestBody(s.body, 'bodyFatPct');
  const tileW = (chartW + space(8) - space(2)) / 2 - 1;

  const c = a.cur;
  const p = a.prev;
  const periodName = compareBy === 'week' ? 'Last 7 days' : 'Last 30 days';

  return (
    <Screen>
      <TopBar>
        <Eyebrow>Progress</Eyebrow>
      </TopBar>
      <Display style={{ marginTop: space(2) }}>
        Proof it’s <Italic>working.</Italic>
      </Display>

      <ProgressSummary />
      {!hasWorkouts ? (
        <Empty
          icon="stats-chart-outline"
          title="Your charts fill in as you log"
          text="Finish a workout (tick off your sets) and this page lights up — consistency, strength, volume, PRs and more."
        >
          <Button title="Start a workout" small onPress={() => router.push('/train')} />
        </Empty>
      ) : null}

      <Button
        title={showAll ? 'Hide the detailed charts' : 'See all charts'}
        variant="secondary"
        style={{ marginTop: space(5) }}
        onPress={() => setShowAll((v) => !v)}
      />

      {showAll ? (
        <>
          {/* ── At a glance ── */}
          <SectionHeader title="At a glance" />
          <Row gap={2} style={{ marginBottom: space(3) }}>
            <Chip label="This week vs last" active={compareBy === 'week'} onPress={() => setCompareBy('week')} />
            <Chip label="30 days vs the 30 before" active={compareBy === 'month'} onPress={() => setCompareBy('month')} />
          </Row>
          <Text style={small}>{`${periodName}, compared with the ${compareBy === 'week' ? '7' : '30'} days before`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(2) }}>
            <DeltaTile compare width={tileW} label="Workouts" value={String(c.workouts)} delta={pctChange(c.workouts, p.workouts)} />
            <DeltaTile compare width={tileW} label="Working sets" value={String(c.sets)} delta={pctChange(c.sets, p.sets)} />
            <DeltaTile
              compare
              width={tileW}
              label="Volume lifted"
              value={compact(w(c.volumeKg))}
              unit={wl}
              delta={pctChange(c.volumeKg, p.volumeKg)}
            />
            <DeltaTile
              compare
              width={tileW}
              label="Time training"
              value={String(Math.round(c.minutes / 6) / 10)}
              unit="h"
              delta={pctChange(c.minutes, p.minutes)}
            />
            <DeltaTile
              compare
              width={tileW}
              label="Avg session"
              value={String(c.avgMinutes)}
              unit="min"
              delta={pctChange(c.avgMinutes, p.avgMinutes)}
            />
            <DeltaTile compare width={tileW} label="Reps" value={compact(c.reps)} delta={pctChange(c.reps, p.reps)} />
            <DeltaTile compare width={tileW} label="New bests" value={String(c.prs)} delta={pctChange(c.prs, p.prs)} />
            <DeltaTile
              compare
              width={tileW}
              label="Steps a day"
              value={c.avgSteps != null ? compact(c.avgSteps) : '—'}
              delta={c.avgSteps != null && p.avgSteps != null ? pctChange(c.avgSteps, p.avgSteps) : undefined}
            />
            <DeltaTile
              compare
              width={tileW}
              label="Active days"
              value={String(c.activeDays)}
              delta={pctChange(c.activeDays, p.activeDays)}
            />
            <DeltaTile
              compare
              width={tileW}
              label="How it felt"
              value={c.avgMood != null ? c.avgMood.toFixed(1) : '—'}
              unit={c.avgMood != null ? '/ 5' : undefined}
              delta={c.avgMood != null && p.avgMood != null ? pctChange(c.avgMood, p.avgMood) : undefined}
            />
          </View>

          {/* ── Targets ── */}
          <SectionHeader title="Targets" action="+ New" onAction={() => router.push('/target-new')} />
          {activeTargets.length ? (
            <View style={{ gap: space(3) }}>
              {activeTargets.map((t) => (
                <TargetCard key={t.id} t={t} />
              ))}
            </View>
          ) : (
            <Empty
              icon="flag-outline"
              title="Give your goals a finish line"
              text="A target is a number and a date — like a 135 lb hip thrust in 8 weeks. Set one yourself, or let your coach suggest a few."
            >
              <Row gap={2}>
                <Button title="New target" small onPress={() => router.push('/target-new')} />
                <Button title="Ask my coach" small variant="secondary" onPress={() => router.push('/coach')} />
              </Row>
            </Empty>
          )}
          {pastTargets.length ? (
            <Pressable onPress={() => setShowPast(!showPast)} style={{ marginTop: space(3) }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted }}>
                {showPast ? 'Hide' : 'Show'} finished & archived ({pastTargets.length})
              </Text>
            </Pressable>
          ) : null}
          {showPast ? (
            <View style={{ gap: space(3), marginTop: space(3) }}>
              {pastTargets.map((t) => (
                <TargetCard key={t.id} t={t} />
              ))}
            </View>
          ) : null}

          {/* ── Period filter for everything below ── */}
          <View style={{ marginTop: space(8), gap: space(2) }}>
            <Text style={small}>Charts below show</Text>
            <Row gap={2}>
              {RANGES.map((r, i) => (
                <Chip key={r.label} label={r.label} active={rangeIdx === i} onPress={() => setRangeIdx(i)} />
              ))}
            </Row>
          </View>

          {/* ── Consistency ── */}
          <SectionHeader title="Consistency" />
          <View style={{ gap: space(3) }}>
            <ChartCard
              title="Training calendar"
              subtitle={`Every day you trained, last ${heatWeeks} weeks · lighter = more volume`}
              table={Object.entries(a.byDay)
                .filter(([d]) => d > todayKey(addDays(new Date(), -heatWeeks * 7)))
                .sort((x, y) => y[0].localeCompare(x[0]))
                .slice(0, 60)
                .map(([d, n]) => [fmtDate(d), plural(n, 'workout')])}
            >
              <Heatmap
                counts={a.byDay}
                intensity={volByDay}
                describe={(d) =>
                  `${new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${plural(a.byDay[d] ?? 0, 'workout')}${volByDay[d] ? ` · ${fmtW(volByDay[d])}` : ''}`
                }
                weeks={heatWeeks}
                width={chartW}
              />
            </ChartCard>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
              <DeltaTile width={tileW} label="Day streak" value={String(a.streak.currentDays)} unit={`best ${a.streak.longestDays}`} />
              <DeltaTile
                width={tileW}
                label={`Weeks at ${s.profile.daysPerWeek}+`}
                value={String(a.streak.currentWeeks)}
                unit={`best ${a.streak.longestWeeks}`}
              />
              <DeltaTile
                width={tileW}
                label="Weeks you hit your goal"
                value={a.streak.goalHitRate != null ? `${Math.round(a.streak.goalHitRate * 100)}%` : '—'}
              />
              <DeltaTile
                width={tileW}
                label={`Days trained · last ${range.label}`}
                value={String(activeInRange)}
                unit={`of ${range.days}`}
              />
            </View>
            <ChartCard
              title="Workouts per week"
              subtitle={`Goal ${s.profile.daysPerWeek} a week · bone = goal hit`}
              table={a.weeks.map((x) => [`Week of ${weekLabel(x.week)}`, String(x.workouts)])}
            >
              <Columns
                width={chartW}
                goal={s.profile.daysPerWeek}
                goalLabel="goal"
                format={(n) => String(Math.round(n))}
                data={a.weeks.map((x) => ({
                  label: weekLabel(x.week),
                  value: x.workouts,
                  tip: `Week of ${weekLabel(x.week)} · ${plural(x.workouts, 'workout')}`,
                }))}
              />
            </ChartCard>
          </View>

          {/* ── Training load ── */}
          <SectionHeader title="Training load" />
          <View style={{ gap: space(3) }}>
            <ChartCard
              title={`Volume per week (${wl})`}
              subtitle="Weight × reps across every working set"
              table={a.weeks.map((x) => [`Week of ${weekLabel(x.week)}`, fmtW(x.volumeKg)])}
            >
              <Columns
                width={chartW}
                format={(n) => compact(n)}
                data={a.weeks.map((x) => ({
                  label: weekLabel(x.week),
                  value: w(x.volumeKg),
                  tip: `Week of ${weekLabel(x.week)} · ${fmtW(x.volumeKg)}`,
                }))}
              />
            </ChartCard>
            <ChartCard title="Working sets per week" table={a.weeks.map((x) => [`Week of ${weekLabel(x.week)}`, String(x.sets)])}>
              <Columns
                width={chartW}
                height={110}
                format={(n) => String(Math.round(n))}
                data={a.weeks.map((x) => ({
                  label: weekLabel(x.week),
                  value: x.sets,
                  tip: `Week of ${weekLabel(x.week)} · ${plural(x.sets, 'set')}`,
                }))}
              />
            </ChartCard>
            <ChartCard
              title="Average session length (min)"
              table={a.weeks.map((x) => [`Week of ${weekLabel(x.week)}`, x.avgMinutes ? `${x.avgMinutes} min` : '—'])}
            >
              <Columns
                width={chartW}
                height={110}
                format={(n) => String(Math.round(n))}
                data={a.weeks.map((x) => ({
                  label: weekLabel(x.week),
                  value: x.avgMinutes,
                  tip: `Week of ${weekLabel(x.week)} · ${x.avgMinutes ? `${x.avgMinutes} min average` : 'no workouts'}`,
                }))}
              />
            </ChartCard>
          </View>

          {/* ── Strength ── */}
          <SectionHeader title="Strength" />
          <View style={{ gap: space(3) }}>
            {chosenLift ? (
              <ChartCard
                title={`Estimated 1-rep max · ${chosenLift}`}
                subtitle={
                  liftChange != null
                    ? `${liftChange >= 0 ? '+' : ''}${Math.round(liftChange)}% since ${fmtDate(liftSeries[0].date)} · best set each session`
                    : 'Best set each session'
                }
                table={[...liftSeries]
                  .reverse()
                  .map((x) => [fmtDate(x.date), `${displayWeight(x.e1rmKg, u)} ${wl} (from ${displayWeight(x.topWeightKg, u)}×${x.reps})`])}
              >
                <Row gap={2} style={{ flexWrap: 'wrap' }}>
                  {a.lifts.slice(0, 6).map((l) => (
                    <Chip key={l} label={l} active={l === chosenLift} onPress={() => setLift(l)} />
                  ))}
                </Row>
                <Trend
                  width={chartW}
                  points={liftSeries.map((x) => ({ t: +new Date(x.date + 'T12:00'), v: w(x.e1rmKg), pr: liftPrDays.has(x.date) }))}
                  formatY={(n) => `${Math.round(n)}`}
                  tip={(i) => {
                    const x = liftSeries[i];
                    return `${fmtDate(x.date)} · ${displayWeight(x.e1rmKg, u)} ${wl} est. max · best set ${displayWeight(x.topWeightKg, u)}×${x.reps}${liftPrDays.has(x.date) ? ' · new best' : ''}`;
                  }}
                />
              </ChartCard>
            ) : (
              <Card>
                <Body muted style={{ fontSize: 14 }}>
                  Log a weighted lift in two or more sessions and its strength curve shows up here.
                </Body>
              </Card>
            )}
            <ChartCard
              title="New bests per month"
              subtitle="Any lift whose estimated max went up"
              table={prMonths.map((x) => [x.tip.split(' · ')[0], String(x.value)])}
            >
              <Columns width={chartW} height={100} format={(n) => String(Math.round(n))} data={prMonths} hint="Tap a month" />
            </ChartCard>
            {a.prs.length ? (
              <ChartCard title="Latest bests">
                {[...a.prs]
                  .reverse()
                  .slice(0, 6)
                  .map((x, i) => (
                    <Row key={i} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                      <Row gap={2} style={{ flex: 1 }}>
                        <Icon name="trophy-outline" size={14} color={colors.brass} />
                        <Text style={[small, { color: colors.cream, flex: 1 }]} numberOfLines={1}>
                          {x.name}
                        </Text>
                      </Row>
                      <Text style={small}>{`${displayWeight(x.weightKg, u)}×${x.reps} · ${fmtDate(x.date)}`}</Text>
                    </Row>
                  ))}
              </ChartCard>
            ) : null}
          </View>

          {/* ── Training mix ── */}
          <SectionHeader title="Training mix" />
          <View style={{ gap: space(3) }}>
            <ChartCard
              title="Working sets by body area"
              subtitle={`Last ${range.label}`}
              table={Object.entries(a.mix.regions)
                .sort((x, y) => y[1] - x[1])
                .map(([k, v]) => [k, String(v)])}
            >
              {Object.keys(a.mix.regions).length ? (
                <HBars
                  highlightMax
                  format={(n) => String(n)}
                  rows={Object.entries(a.mix.regions)
                    .sort((x, y) => y[1] - x[1])
                    .map(([label, value]) => ({ label, value }))}
                />
              ) : (
                <Text style={small}>Nothing logged in this period yet.</Text>
              )}
            </ChartCard>
            {a.gaps.length ? (
              <Card style={{ gap: space(2) }}>
                <Text style={titleSt}>Not trained lately</Text>
                <Text style={small}>Strength areas you haven’t worked in 10+ days — worth a look if they’re part of your goals.</Text>
                {a.gaps.map((g) => (
                  <Row key={g.region} style={{ justifyContent: 'space-between' }}>
                    <Text style={[small, { color: colors.cream }]}>{g.region}</Text>
                    <Text style={small}>{g.days == null ? 'never logged' : `${g.days} days ago`}</Text>
                  </Row>
                ))}
              </Card>
            ) : null}
            <ChartCard title="Rep ranges" subtitle="Strength working sets by reps">
              <SplitBar parts={Object.entries(a.mix.repRanges).map(([label, value]) => ({ label, value }))} />
            </ChartCard>
            <ChartCard
              title="How you train your sets"
              subtitle={a.mix.supersetShare ? `${Math.round(a.mix.supersetShare * 100)}% of exercises done in supersets` : undefined}
            >
              <SplitBar
                parts={[
                  { label: 'Working', value: a.mix.kinds.working },
                  { label: 'To failure', value: a.mix.kinds.toFailure },
                  { label: 'Drop sets', value: a.mix.kinds.drop },
                  { label: 'Warm-ups', value: a.mix.kinds.warmup },
                ]}
              />
            </ChartCard>
            {a.mix.top.length ? (
              <ChartCard title="Most-done exercises" subtitle={`Sessions in the last ${range.label}`}>
                <HBars format={(n) => plural(n, 'session')} rows={a.mix.top.map(([label, value]) => ({ label, value }))} />
              </ChartCard>
            ) : null}
          </View>

          {/* ── Rhythm ── */}
          <SectionHeader title="Your rhythm" />
          <View style={{ gap: space(3) }}>
            <ChartCard title="Workouts by day of the week" subtitle={`Last ${range.label}`}>
              <HBars highlightMax format={(n) => String(n)} rows={a.rhythm.weekday.map((value, i) => ({ label: WEEKDAYS[i], value }))} />
            </ChartCard>
            <ChartCard
              title="Time of day"
              subtitle={
                a.rhythm.bestTime
                  ? `You feel best training in the ${a.rhythm.bestTime.slot.toLowerCase()} (${a.rhythm.bestTime.mood.toFixed(1)}/5)`
                  : 'When you start your workouts'
              }
            >
              <HBars
                highlightMax
                format={(n) => String(n)}
                rows={Object.entries(a.rhythm.tod).map(([label, value]) => ({ label, value }))}
              />
            </ChartCard>
            {a.weeks.some((x) => x.avgMood != null) ? (
              <ChartCard title="How workouts felt" subtitle="Average rating per week (1 = rough · 5 = unstoppable)">
                <Trend
                  width={chartW}
                  height={110}
                  domain={[1, 5]}
                  points={a.weeks.filter((x) => x.avgMood != null).map((x) => ({ t: +new Date(x.week + 'T12:00'), v: x.avgMood! }))}
                  formatY={(n) => n.toFixed(1)}
                  tip={(i) => {
                    const x = a.weeks.filter((y) => y.avgMood != null)[i];
                    return `Week of ${weekLabel(x.week)} · ${x.avgMood!.toFixed(1)} / 5`;
                  }}
                />
              </ChartCard>
            ) : null}
          </View>

          {/* ── Steps ── */}
          <SectionHeader title="Steps" action="+ Log" onAction={() => router.push('/log-steps')} />
          {stepPts.length >= 2 ? (
            <View style={{ gap: space(3) }}>
              <ChartCard
                title="Daily steps"
                subtitle={`Goal ${stepGoal.toLocaleString()} · hit on ${stepDaysHit} of ${stepPts.length} days${bestStepDay ? ` · best ${bestStepDay.steps!.toLocaleString()} on ${fmtDate(bestStepDay.date)}` : ''}`}
                table={[...stepPts].reverse().map((x) => [fmtDate(x.date), x.steps!.toLocaleString()])}
              >
                <Trend
                  width={chartW}
                  points={stepPts.map((x) => ({ t: +new Date(x.date + 'T12:00'), v: x.steps! }))}
                  smooth={stepPts.map((x) => x.avg7 ?? x.steps!)}
                  smoothLabel="7-day average"
                  rawLabel="Each day"
                  goal={stepGoal}
                  goalLabel="Step goal"
                  formatY={(n) => compact(n)}
                  tip={(i) =>
                    `${fmtDate(stepPts[i].date)} · ${stepPts[i].steps!.toLocaleString()} steps${stepPts[i].avg7 ? ` · 7-day avg ${Math.round(stepPts[i].avg7!).toLocaleString()}` : ''}`
                  }
                />
              </ChartCard>
              <ChartCard title="Average steps by weekday">
                <HBars
                  highlightMax
                  format={(n) => n.toLocaleString()}
                  rows={a.stepsWd.map((value, i) => ({ label: WEEKDAYS[i], value }))}
                />
              </ChartCard>
            </View>
          ) : (
            <Empty
              icon="footsteps-outline"
              title="Log a few days of steps"
              text="Two or more days and your step trend, 7-day average and best weekdays appear here."
            >
              <Button title="Log steps" small onPress={() => router.push('/log-steps')} />
            </Empty>
          )}

          {/* ── Body ── */}
          <SectionHeader title="Body" action="+ Log" onAction={() => router.push('/log-body')} />
          {a.weight.pts.length >= 2 ? (
            <View style={{ gap: space(3) }}>
              <ChartCard
                title={`Weight (${wl})`}
                subtitle={[
                  a.weight.perWeek != null
                    ? `${a.weight.perWeek >= 0 ? '+' : ''}${w(a.weight.perWeek).toFixed(1)} ${wl} a week (trend)`
                    : null,
                  goalWeight != null ? `${Math.abs(w(a.weight.avg[a.weight.avg.length - 1] - goalWeight)).toFixed(1)} ${wl} to goal` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                table={[...a.weight.pts].reverse().map((x) => [fmtDate(x.date), `${displayWeight(x.value, u)} ${wl}`])}
              >
                <Trend
                  width={chartW}
                  points={a.weight.pts.map((x) => ({ t: +new Date(x.date + 'T12:00'), v: w(x.value) }))}
                  smooth={a.weight.avg.map(w)}
                  smoothLabel="Trend (7-entry average)"
                  rawLabel="Weigh-ins"
                  goal={goalWeight != null ? w(goalWeight) : undefined}
                  goalLabel="Goal weight"
                  formatY={(n) => n.toFixed(0)}
                  tip={(i) =>
                    `${fmtDate(a.weight.pts[i].date)} · ${displayWeight(a.weight.pts[i].value, u)} ${wl} · trend ${w(a.weight.avg[i]).toFixed(1)}`
                  }
                />
              </ChartCard>
              {(
                [
                  ['Waist', a.waist, 'cm'],
                  ['Hips', a.hips, 'cm'],
                  ['Body fat', a.fat, '%'],
                ] as const
              )
                .filter(([, t]) => t.pts.length >= 2)
                .map(([name, t, unit]) => {
                  const conv = (v: number) => (unit === 'cm' && u === 'us' ? v / 2.54 : v);
                  const un = unit === 'cm' ? (u === 'us' ? 'in' : 'cm') : '%';
                  const ch = conv(t.pts[t.pts.length - 1].value) - conv(t.pts[0].value);
                  return (
                    <ChartCard
                      key={name}
                      title={`${name} (${un})`}
                      subtitle={`${ch >= 0 ? '+' : ''}${ch.toFixed(1)} ${un} since ${fmtDate(t.pts[0].date)}`}
                      table={[...t.pts].reverse().map((x) => [fmtDate(x.date), `${conv(x.value).toFixed(1)} ${un}`])}
                    >
                      <Trend
                        width={chartW}
                        height={100}
                        points={t.pts.map((x) => ({ t: +new Date(x.date + 'T12:00'), v: conv(x.value) }))}
                        formatY={(n) => n.toFixed(1)}
                        tip={(i) => `${fmtDate(t.pts[i].date)} · ${conv(t.pts[i].value).toFixed(1)} ${un}`}
                      />
                    </ChartCard>
                  );
                })}
            </View>
          ) : (
            <Empty
              icon="scale-outline"
              title="Log a few weigh-ins"
              text="Once you have two or more, your trend line, weekly rate of change and distance to goal show up here. Only you ever see this."
            >
              <Button title="Log weight" small onPress={() => router.push('/log-body')} />
            </Empty>
          )}

          {/* ── Recovery ── */}
          <SectionHeader title="Recovery" />
          {hasRecovery ? (
            <Card>
              <Body muted style={{ fontSize: 13, marginBottom: space(3) }}>
                Sleep, last 14 nights (h)
              </Body>
              <Bars data={sleep} width={chartW} goal={7.5} color={colors.mocha} highlight={colors.latte} height={90} />
              {hrv.length > 1 ? (
                <>
                  <Body muted style={{ fontSize: 13, marginTop: space(6), marginBottom: space(3) }}>
                    HRV trend (ms)
                  </Body>
                  <LineChart data={hrv} width={chartW} height={100} color={colors.latte} />
                </>
              ) : null}
            </Card>
          ) : (
            <Empty
              icon="moon-outline"
              title="No recovery data yet"
              text="Connect Apple Health (RingConn syncs through it) or Oura in the You tab to see sleep and HRV."
            >
              <Button title="Connect a wearable" small variant="secondary" onPress={() => router.push('/you')} />
            </Empty>
          )}

          {/* ── All time ── */}
          {hasWorkouts ? (
            <>
              <SectionHeader title="All time" />
              <Text style={[small, { marginBottom: space(2) }]}>{a.life.since ? `Since ${fmtDate(a.life.since.slice(0, 10))}` : ''}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
                <DeltaTile width={tileW} label="Workouts" value={String(a.life.workouts)} />
                <DeltaTile width={tileW} label="Hours trained" value={String(Math.round(a.life.minutes / 60))} />
                <DeltaTile width={tileW} label="Total lifted" value={compact(w(a.life.volumeKg))} unit={wl} />
                <DeltaTile width={tileW} label="That’s about" value={String(Math.max(0, Math.round(a.life.volumeKg / 1500)))} unit="cars" />
                <DeltaTile width={tileW} label="Reps" value={compact(a.life.reps)} />
                <DeltaTile width={tileW} label="Working sets" value={compact(a.life.sets)} />
                {a.life.distanceKm ? (
                  <DeltaTile
                    width={tileW}
                    label="Distance"
                    value={(u === 'us' ? a.life.distanceKm / 1.609344 : a.life.distanceKm).toFixed(1)}
                    unit={u === 'us' ? 'mi' : 'km'}
                  />
                ) : null}
                {a.life.heaviest ? (
                  <DeltaTile
                    width={tileW}
                    label={`Heaviest · ${a.life.heaviest.name}`}
                    value={displayWeight(a.life.heaviest.weightKg, u)}
                    unit={`${wl} × ${a.life.heaviest.reps}`}
                  />
                ) : null}
                {a.life.longest ? (
                  <DeltaTile width={tileW} label="Longest session" value={String(a.life.longest.minutes)} unit="min" />
                ) : null}
                {a.life.biggest ? (
                  <DeltaTile width={tileW} label="Biggest session" value={compact(w(a.life.biggest.volumeKg))} unit={wl} />
                ) : null}
              </View>
            </>
          ) : null}

          {measurements.length ? (
            <>
              <SectionHeader title="Body log" />
              <Card style={{ paddingVertical: space(2) }}>
                {bf ? (
                  <Text style={{ fontFamily: fonts.body, color: colors.textMuted, fontSize: 12, paddingVertical: space(2) }}>
                    Latest body fat: {bf.bodyFatPct}%
                  </Text>
                ) : null}
                {measurements.map((m, i) => (
                  <Row
                    key={m.id}
                    style={{
                      paddingVertical: space(3),
                      borderTopWidth: i || bf ? 1 : 0,
                      borderTopColor: colors.line,
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text style={{ fontFamily: fonts.bodyMedium, color: colors.cream }}>{fmtDate(m.date)}</Text>
                    <Text style={{ fontFamily: fonts.body, color: colors.textMuted, flex: 1, textAlign: 'right', marginRight: space(3) }}>
                      {[
                        m.weightKg != null && `${displayWeight(m.weightKg, u)} ${wl}`,
                        m.bodyFatPct != null && `${m.bodyFatPct}%`,
                        m.waistCm != null && `waist ${u === 'us' ? (m.waistCm / 2.54).toFixed(1) + '″' : m.waistCm.toFixed(0) + 'cm'}`,
                        m.hipsCm != null && `hips ${u === 'us' ? (m.hipsCm / 2.54).toFixed(1) + '″' : m.hipsCm.toFixed(0) + 'cm'}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    <Pressable
                      onPress={() => s.deleteBody(m.id)}
                      hitSlop={10}
                      accessibilityLabel={`Delete the entry from ${fmtDate(m.date)}`}
                    >
                      <Icon name="close" size={15} color={colors.textFaint} />
                    </Pressable>
                  </Row>
                ))}
              </Card>
            </>
          ) : null}
        </>
      ) : null}
      <View style={{ height: space(4) }} />
    </Screen>
  );
}

const small = { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted } as const;
const titleSt = { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.cream } as const;
