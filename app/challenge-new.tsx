import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Body, Button, Card, Chip, Field, Icon, Row, Screen } from '@/src/components/ui';
import { type ChallengeMode, createChallenge, MAX_TASKS, type PlanItem, TASK_EXAMPLES, TASK_POINTS } from '@/src/social/api';
import { BUILT_IN_CHALLENGES, type BuiltInChallenge } from '@/src/social/builtins';
import { PlanBuilder } from '@/src/social/PlanBuilder';
import { todayKey } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';

const LENGTHS = [
  { label: '2 weeks', days: 14 },
  { label: '30 days', days: 30 },
  { label: '60 days', days: 60 },
  { label: '75 days', days: 75 },
];

function nextMonday() {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d;
}

export default function NewChallenge() {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<ChallengeMode>('any');
  const [start, setStart] = useState<'today' | 'tomorrow' | 'monday'>('today');
  const [days, setDays] = useState(30);
  const [solo, setSolo] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [customDays, setCustomDays] = useState<string | null>(null); // non-null = custom length
  const [description, setDescription] = useState('');
  const [tasks, setTasks] = useState<string[]>([]);
  const [taskText, setTaskText] = useState('');
  const [scoring, setScoring] = useState({ workouts: true, steps: true, streaks: true, plan: true });
  const [stepGoal, setStepGoal] = useState('8000');
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  /** Fill the form from a built-in challenge — everything stays editable. */
  const applyBuiltIn = (b: BuiltInChallenge) => {
    setPicked(b.key);
    setName(b.name);
    setDescription(b.description);
    setMode('any');
    setTasks(b.tasks.slice(0, MAX_TASKS));
    if (LENGTHS.some((l) => l.days === b.days)) {
      setDays(b.days);
      setCustomDays(null);
    } else setCustomDays(String(b.days));
    setScoring((x) => ({ ...x, ...b.scoring }));
    setStepGoal(String(b.stepGoal));
  };

  const startDate = (() => {
    const d = start === 'monday' ? nextMonday() : new Date();
    if (start === 'tomorrow') d.setDate(d.getDate() + 1);
    return d;
  })();
  const length = customDays !== null ? parseInt(customDays, 10) : days;
  const lengthOk = Number.isInteger(length) && length >= 1 && length <= 120;
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + (lengthOk ? length : 1) - 1);

  const toggle = (k: keyof typeof scoring) => setScoring((s) => ({ ...s, [k]: !s[k] }));
  const goal = parseInt(stepGoal, 10);
  const planOnly = mode === 'plan';
  const problem = !name.trim()
    ? 'Give your challenge a name.'
    : !lengthOk
      ? 'Length should be between 1 and 120 days.'
      : planOnly && plan.length === 0
        ? 'Add at least one workout to the plan.'
        : !(scoring.workouts || scoring.steps || scoring.streaks)
          ? 'Pick at least one way to earn points.'
          : scoring.steps && !(goal >= 1000 && goal <= 50000)
            ? 'Step goal should be between 1,000 and 50,000.'
            : null;

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const c = await createChallenge({
        name,
        mode,
        startsOn: todayKey(startDate),
        endsOn: todayKey(endDate),
        scoreWorkouts: scoring.workouts,
        scoreSteps: scoring.steps,
        scoreStreaks: scoring.streaks,
        scorePlan: !planOnly && scoring.plan && plan.length > 0,
        stepGoal: scoring.steps ? goal : 8000,
        plan,
        description,
        tasks,
      });
      router.replace({ pathname: '/challenge/[id]', params: solo ? { id: c.id } : { id: c.id, fresh: '1' } });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const fmtLong = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  const pointsLine = [
    scoring.workouts && `+10 per ${planOnly ? 'plan workout' : 'workout'}`,
    scoring.steps && '1 pt per 1,000 steps',
    scoring.streaks && '+3 per streak day',
    tasks.length > 0 && `+${TASK_POINTS} per daily goal`,
    !planOnly && plan.length > 0 && scoring.plan && '+5 plan bonus',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Screen padTop={false} contentStyle={{ gap: space(6), paddingBottom: space(16) }}>
      <View style={{ gap: space(2) }}>
        <Text style={label}>Start from</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
          {BUILT_IN_CHALLENGES.map((b) => (
            <StartCard
              key={b.key}
              title={b.name}
              text={`${b.days} days · ${b.level}`}
              active={picked === b.key}
              onPress={() => applyBuiltIn(b)}
            />
          ))}
          <StartCard
            title="Blank"
            text="Set it up yourself"
            active={picked === null}
            onPress={() => {
              setPicked(null);
              setName('');
              setDescription('');
              setTasks([]);
            }}
          />
        </ScrollView>
      </View>

      <Section label="Who’s in">
        <Segment options={['Just me', 'With friends']} value={solo ? 0 : 1} onChange={(i) => setSolo(i === 0)} />
      </Section>

      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. November lift club" />

      <Section label="What counts">
        <Segment options={['Any workout', 'Group plan']} value={planOnly ? 1 : 0} onChange={(i) => setMode(i ? 'plan' : 'any')} />
      </Section>
      {planOnly || showPlan || plan.length ? (
        <View style={{ gap: space(2), marginTop: -space(3) }}>
          <Text style={label}>{planOnly ? 'The plan · only these workouts count' : 'Shared plan · +5 bonus each'}</Text>
          <PlanBuilder value={plan} onChange={setPlan} />
        </View>
      ) : (
        <Pressable onPress={() => setShowPlan(true)} hitSlop={8} style={{ marginTop: -space(3) }} accessibilityRole="button">
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte }}>+ Add a shared plan (optional)</Text>
        </Pressable>
      )}

      <Section label="Starts">
        <Chip label="Today" active={start === 'today'} onPress={() => setStart('today')} />
        <Chip label="Tomorrow" active={start === 'tomorrow'} onPress={() => setStart('tomorrow')} />
        <Chip label="Next Monday" active={start === 'monday'} onPress={() => setStart('monday')} />
      </Section>

      <Section label="Length">
        {LENGTHS.map((l) => (
          <Chip
            key={l.days}
            label={l.label}
            active={customDays === null && days === l.days}
            onPress={() => {
              setDays(l.days);
              setCustomDays(null);
            }}
          />
        ))}
        <Chip label="Custom" active={customDays !== null} onPress={() => setCustomDays(customDays ?? String(days))} />
      </Section>
      {customDays !== null ? (
        <Field label="How many days?" value={customDays} onChangeText={setCustomDays} keyboardType="number-pad" suffix="days" />
      ) : null}

      <Section label="Points for">
        <Chip label={planOnly ? 'Plan workouts' : 'Workouts'} active={scoring.workouts} onPress={() => toggle('workouts')} />
        <Chip label="Steps" active={scoring.steps} onPress={() => toggle('steps')} />
        <Chip label="Streaks" active={scoring.streaks} onPress={() => toggle('streaks')} />
        {!planOnly && plan.length ? <Chip label="Plan bonus" active={scoring.plan} onPress={() => toggle('plan')} /> : null}
      </Section>
      {scoring.steps ? (
        <Field label="Daily step goal" value={stepGoal} onChangeText={setStepGoal} keyboardType="number-pad" suffix="steps" />
      ) : null}

      <View style={{ gap: space(2) }}>
        <Text style={label}>{`Daily goals (optional, up to ${MAX_TASKS}, +${TASK_POINTS} each)`}</Text>
        {tasks.map((t) => (
          <Row key={t} style={{ justifyContent: 'space-between', paddingVertical: space(1) }}>
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream, flex: 1 }}>• {t}</Text>
            <Pressable onPress={() => setTasks((x) => x.filter((y) => y !== t))} hitSlop={8} accessibilityLabel={`Remove ${t}`}>
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          </Row>
        ))}
        {tasks.length < MAX_TASKS ? (
          <>
            <Row gap={2} style={{ flexWrap: 'wrap' }}>
              {TASK_EXAMPLES.filter((e) => !tasks.includes(e)).map((e) => (
                <Chip key={e} icon="add" label={e} onPress={() => setTasks((x) => (x.length < MAX_TASKS ? [...x, e] : x))} />
              ))}
            </Row>
            <Row gap={2}>
              <Field style={{ flex: 1 }} value={taskText} onChangeText={(t) => setTaskText(t.slice(0, 60))} placeholder="Write your own" />
              <Button
                small
                title="Add"
                disabled={!taskText.trim() || tasks.some((t) => t.toLowerCase() === taskText.trim().toLowerCase())}
                onPress={() => {
                  setTasks((x) => (x.length < MAX_TASKS ? [...x, taskText.trim()] : x));
                  setTaskText('');
                }}
              />
            </Row>
          </>
        ) : (
          <Body muted style={{ fontSize: 12 }}>
            {`That’s the max of ${MAX_TASKS} — remove one to swap it.`}
          </Body>
        )}
      </View>

      <Field
        label="Goal or house rules (optional)"
        value={description}
        onChangeText={(t) => setDescription(t.slice(0, 500))}
        placeholder="e.g. Loser buys coffee."
        multiline
      />

      <Card tone="bone" style={{ gap: space(1) }}>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onBone }}>
          {`Starts ${fmtLong(startDate)} · ends ${fmt(endDate)}`}
        </Text>
        {pointsLine ? <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted }}>{pointsLine}</Text> : null}
        {!solo ? (
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.onBoneMuted, marginTop: space(1) }}>
            Members see your workouts and steps from these dates. Never your body stats.
          </Text>
        ) : null}
      </Card>
      <Button
        title={solo ? 'Create challenge' : 'Create & invite friends'}
        variant="accent"
        loading={busy}
        disabled={!!problem}
        onPress={create}
      />
      {problem && name.trim() ? <Body style={{ color: colors.sand, fontSize: 13, marginTop: -space(3) }}>{problem}</Body> : null}
      {err ? <Body style={{ color: colors.sand, fontSize: 14 }}>{err}</Body> : null}
    </Screen>
  );
}

function StartCard({ title, text, active, onPress }: { title: string; text: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        width: 150,
        padding: space(3),
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: active ? colors.burgundy : colors.line,
        backgroundColor: active ? colors.burgundyDeep : colors.card,
      }}
    >
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream }} numberOfLines={1}>
        {title}
      </Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>{text}</Text>
    </Pressable>
  );
}

function Segment({ options, value, onChange }: { options: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, padding: 4 }}>
      {options.map((o, i) => (
        <Pressable
          key={o}
          onPress={() => onChange(i)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === i }}
          style={{
            flex: 1,
            alignItems: 'center',
            paddingVertical: space(2.5),
            borderRadius: radius.pill,
            backgroundColor: value === i ? colors.latte : 'transparent',
          }}
        >
          <Text
            style={{
              fontFamily: value === i ? fonts.bodyBold : fonts.bodyMedium,
              fontSize: 14,
              color: value === i ? colors.onBone : colors.textMuted,
            }}
          >
            {o}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function Section({ label: text, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space(2) }}>
      <Text style={label}>{text}</Text>
      <Row gap={2} style={{ flexWrap: 'wrap' }}>
        {children}
      </Row>
    </View>
  );
}

const label = { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 } as const;
