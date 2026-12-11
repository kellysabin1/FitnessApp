import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { syncUp } from '../social/api';
import { healthForDate, todayKey, useStore } from '../store';
import { colors, fonts, radius, space } from '../theme';
import { inputToKg, kgToLb, weightLabel } from '../units';
import { ProgressBar } from './TargetCard';
import { Body, Button, Card, Field, Row, Screen, tap } from './ui';

export type QuickLogTab = 'weight' | 'steps' | 'measurements';
const TABS: { key: QuickLogTab; label: string }[] = [
  { key: 'weight', label: 'Weight' },
  { key: 'steps', label: 'Steps' },
  { key: 'measurements', label: 'Measurements' },
];

const dayKey = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return todayKey(d);
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/** One sheet for the numbers you log by hand: weight, steps and measurements. */
export function QuickLog({ initial }: { initial: QuickLogTab }) {
  const [tab, setTab] = useState<QuickLogTab>(initial);
  const [yesterday, setYesterday] = useState(false);
  const day = dayKey(yesterday ? -1 : 0);
  return (
    <Screen padTop={false} contentStyle={{ gap: space(4), paddingBottom: space(16) }}>
      <View style={st.seg}>
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: tab === t.key }}
            style={[st.segItem, tab === t.key && st.segOn]}
          >
            <Text style={[st.segText, tab === t.key && { color: colors.onBone, fontFamily: fonts.bodyBold }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={() => setYesterday((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Change day"
        style={{ alignSelf: 'center' }}
      >
        <Text style={st.when}>
          {yesterday
            ? 'Yesterday · tap for today'
            : `Today · ${new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}
        </Text>
      </Pressable>
      {tab === 'weight' ? <WeightLog day={day} /> : tab === 'steps' ? <StepsLog day={day} /> : <MeasureLog day={day} />}
    </Screen>
  );
}

function BigNumber({
  value,
  onChange,
  unit,
  step,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  unit: string;
  step?: number;
  label: string;
}) {
  const nudge = (d: number) => {
    tap();
    const n = parseFloat(value.replace(/,/g, '')) || 0;
    onChange(String(round1(n + d)));
  };
  return (
    <View style={{ alignItems: 'center', gap: space(3) }}>
      <Row gap={2} style={{ alignItems: 'flex-end' }}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={colors.textFaint}
          accessibilityLabel={label}
          style={st.big}
          selectTextOnFocus
        />
        <Text style={st.unit}>{unit}</Text>
      </Row>
      {step ? (
        <Row gap={3}>
          {[-step, step].map((d) => (
            <Pressable key={d} onPress={() => nudge(d)} accessibilityRole="button" style={st.nudge}>
              <Text style={st.nudgeText}>{`${d > 0 ? '+' : '−'}${Math.abs(d)}`}</Text>
            </Pressable>
          ))}
        </Row>
      ) : null}
    </View>
  );
}

function WeightLog({ day }: { day: string }) {
  const units = useStore((s) => s.units);
  const body = useStore((s) => s.body);
  const goalKg = useStore((s) => s.profile.goalWeightKg);
  const addBody = useStore((s) => s.addBody);
  const weighIns = body.filter((b) => b.weightKg != null).sort((a, b) => a.date.localeCompare(b.date));
  const last = weighIns[weighIns.length - 1];
  const toU = (kg: number) => (units === 'us' ? kgToLb(kg) : kg);
  const wl = weightLabel(units);
  const [text, setText] = useState(last?.weightKg ? String(round1(toU(last.weightKg))) : '');
  const kg = inputToKg(text, units);

  const weekAgo = dayKey(-7);
  const lastWeek = [...weighIns].reverse().find((b) => b.date <= weekAgo);
  const recent = weighIns.filter((b) => b.date > weekAgo).map((b) => b.weightKg!);
  const avg7 = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : undefined;
  const first = weighIns[0];
  const progress =
    goalKg && first?.weightKg && kg && first.weightKg !== goalKg ? (first.weightKg - kg) / (first.weightKg - goalKg) : undefined;

  return (
    <>
      <BigNumber value={text} onChange={setText} unit={wl} step={0.2} label={`Weight in ${wl}`} />
      {goalKg && kg ? (
        <Card tone="bone" style={{ gap: space(1) }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={st.boneTitle}>
              {Math.abs(kg - goalKg) < 0.2 ? 'At your goal' : `${round1(Math.abs(toU(kg - goalKg)))} ${wl} to your goal`}
            </Text>
            <Text style={st.boneSub}>{`${round1(toU(kg))} → ${round1(toU(goalKg))}`}</Text>
          </Row>
          {progress != null ? <ProgressBar progress={Math.max(0, Math.min(1, progress))} /> : null}
          <Text style={[st.boneSub, { marginTop: space(2) }]}>
            {[
              lastWeek?.weightKg
                ? `${kg - lastWeek.weightKg >= 0 ? '+' : '−'}${round1(Math.abs(toU(kg - lastWeek.weightKg)))} ${wl} since last week`
                : '',
              avg7 != null ? `7-day average ${round1(toU(avg7))}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Card>
      ) : null}
      <Text style={st.hint}>Morning weigh-ins give the steadiest trend.</Text>
      <Button
        title="Save weight"
        variant="accent"
        disabled={!kg}
        onPress={() => {
          addBody({ date: day, weightKg: kg });
          router.back();
        }}
      />
    </>
  );
}

function StepsLog({ day }: { day: string }) {
  const health = useStore((s) => s.health);
  const goal = useStore((s) => s.profile.stepGoal);
  const upsert = useStore((s) => s.upsertHealth);
  const current = healthForDate(health, day).steps;
  const [text, setText] = useState(current != null ? String(current) : '');
  const [seenDay, setSeenDay] = useState(day);
  if (day !== seenDay) {
    setSeenDay(day);
    setText(String(healthForDate(health, day).steps ?? ''));
  }
  const [err, setErr] = useState<string | null>(null);
  const n = parseInt(text.replace(/[^0-9]/g, ''), 10);
  const week = Array.from({ length: 7 }, (_, i) => healthForDate(health, dayKey(-i)).steps).filter((x): x is number => x != null);
  const avg = week.length ? Math.round(week.reduce((a, b) => a + b, 0) / week.length) : undefined;

  const save = async () => {
    upsert([{ date: day, steps: n, source: 'manual' }]);
    try {
      await syncUp();
      router.back();
    } catch (e) {
      setErr(`Saved on this phone, but couldn’t share it yet: ${(e as Error).message}`);
    }
  };

  return (
    <>
      <BigNumber value={text} onChange={setText} unit="steps" label="Steps" />
      {goal && n >= 0 ? (
        <Card tone="bone" style={{ gap: space(1) }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={st.boneTitle}>{n >= goal ? 'Step goal hit' : `${(goal - n).toLocaleString()} to your goal`}</Text>
            <Text style={st.boneSub}>{`Goal ${goal.toLocaleString()}`}</Text>
          </Row>
          <ProgressBar progress={Math.min(1, n / goal)} />
          {avg != null ? <Text style={[st.boneSub, { marginTop: space(2) }]}>{`7-day average ${avg.toLocaleString()}`}</Text> : null}
        </Card>
      ) : null}
      <Text style={st.hint}>Type the total from your Health or ring app.</Text>
      <Button title="Save steps" variant="accent" disabled={!(n >= 0 && n <= 200000)} onPress={save} />
      {err ? <Body style={{ color: colors.sand, fontSize: 14 }}>{err}</Body> : null}
    </>
  );
}

function MeasureLog({ day }: { day: string }) {
  const units = useStore((s) => s.units);
  const addBody = useStore((s) => s.addBody);
  const [bf, setBf] = useState('');
  const [waist, setWaist] = useState('');
  const [hips, setHips] = useState('');
  const lenUnit = units === 'us' ? 'in' : 'cm';
  const toCm = (v: string) => {
    const n = parseFloat(v);
    if (Number.isNaN(n)) return undefined;
    return units === 'us' ? n * 2.54 : n;
  };
  return (
    <>
      <Row>
        <Field style={{ flex: 1 }} label="Waist" value={waist} onChangeText={setWaist} keyboardType="decimal-pad" suffix={lenUnit} />
        <Field style={{ flex: 1 }} label="Hips" value={hips} onChangeText={setHips} keyboardType="decimal-pad" suffix={lenUnit} />
      </Row>
      <Field label="Body fat" value={bf} onChangeText={setBf} keyboardType="decimal-pad" suffix="%" />
      <Button
        title="Save measurements"
        variant="accent"
        disabled={!bf && !waist && !hips}
        onPress={() => {
          addBody({ date: day, bodyFatPct: parseFloat(bf) || undefined, waistCm: toCm(waist), hipsCm: toCm(hips) });
          router.back();
        }}
      />
    </>
  );
}

const st = StyleSheet.create({
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, padding: 4 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: space(2.5), borderRadius: radius.pill },
  segOn: { backgroundColor: colors.latte },
  segText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.textMuted },
  when: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, textDecorationLine: 'underline' },
  big: {
    fontFamily: fonts.display,
    fontSize: 72,
    color: colors.cream,
    textAlign: 'center',
    minWidth: 120,
    maxWidth: 260,
    padding: 0,
    outlineStyle: 'none' as never,
  },
  unit: { fontFamily: fonts.body, fontSize: 18, color: colors.textMuted, marginBottom: space(4) },
  nudge: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: space(4), paddingVertical: space(2.5) },
  nudgeText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.cream },
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onBone },
  boneSub: { fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
});
