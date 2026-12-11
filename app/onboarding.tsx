import { Redirect } from 'expo-router';
import { socialEnabled } from '@/src/config';
import { finishSetup } from '@/src/social/invite';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Body, Button, Chip, Display, Eyebrow, Field, Card, Italic, Row, Screen } from '@/src/components/ui';
import { Experience, Goal, GOAL_LABEL, type Sex, SEX_OPTIONS, todayKey, useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { Units, cmToFtIn, ftInToCm, inputToKg, kgToInput, weightLabel } from '@/src/units';
import { latestBody } from '@/src/stats';

const STEPS = 4;
const STEP_GOALS = ['6000', '8000', '10000', '12000'];

export default function Onboarding() {
  const s = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(s.profile.name || s.account?.displayName || '');
  const [goals, setGoals] = useState<Goal[]>(s.profile.goals);
  const [units, setUnits] = useState<Units>(s.units);
  const h0 = s.profile.heightCm ? cmToFtIn(s.profile.heightCm) : undefined;
  const w0 = latestBody(s.body, 'weightKg')?.weightKg;
  const [ft, setFt] = useState(h0 ? String(h0.ft) : '');
  const [inch, setInch] = useState(h0 ? String(h0.inch) : '');
  const [cm, setCm] = useState(s.profile.heightCm ? String(Math.round(s.profile.heightCm)) : '');
  const [weight, setWeight] = useState(w0 ? kgToInput(w0, s.units) : '');
  const [goalWeight, setGoalWeight] = useState(kgToInput(s.profile.goalWeightKg, s.units));
  const [birthYear, setBirthYear] = useState(s.profile.birthYear ? String(s.profile.birthYear) : '');
  const [sex, setSex] = useState<Sex | undefined>(s.profile.sex);
  const [experience, setExperience] = useState<Experience>(s.profile.experience);
  const [days, setDays] = useState(s.profile.daysPerWeek);
  const [equipment, setEquipment] = useState(s.profile.equipment);
  const [notes, setNotes] = useState(s.profile.notes);
  const [stepGoal, setStepGoal] = useState(String(s.profile.stepGoal));
  const [ownSteps, setOwnSteps] = useState(!STEP_GOALS.includes(String(s.profile.stepGoal)));

  const toggleGoal = (g: Goal) => setGoals((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));

  const finish = () => {
    const heightCm = units === 'us' ? (ft ? ftInToCm(parseInt(ft) || 0, parseInt(inch) || 0) : undefined) : parseFloat(cm) || undefined;
    s.set({ units });
    s.updateProfile({
      name: name.trim(),
      goals,
      heightCm,
      goalWeightKg: inputToKg(goalWeight, units),
      birthYear: parseInt(birthYear) || undefined,
      sex,
      experience,
      daysPerWeek: days,
      equipment,
      notes,
      stepGoal: parseInt(stepGoal) || 8000,
    });
    const w = inputToKg(weight, units);
    if (w && w !== w0) s.addBody({ date: todayKey(), weightKg: w });
    s.set({ onboarded: true });
    finishSetup();
  };

  const canNext = step === 0 ? name.trim().length > 0 : step === 1 ? goals.length > 0 : true;

  if (socialEnabled() && !s.account?.username) return <Redirect href="/welcome" />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={{ paddingBottom: space(10) }}>
        <Row gap={1.5} style={{ marginBottom: space(10) }}>
          {Array.from({ length: STEPS }).map((_, i) => (
            <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? colors.latte : colors.line }} />
          ))}
        </Row>

        {step === 0 && (
          <View style={{ gap: space(5) }}>
            <Eyebrow>Step 1 of 4 · Welcome</Eyebrow>
            <Display>
              Train smarter. <Italic>Get stronger.</Italic>
            </Display>
            <Body muted>Log every lift, flow and walk. Your coach learns your goals, your data and your recovery.</Body>
            <Field label="What should we call you?" value={name} onChangeText={setName} placeholder="Your name" autoFocus />
            <Card tone="bone" style={{ gap: space(1) }}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onBone }}>4 quick steps, about 2 minutes</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.onBoneMuted }}>
                Your answers pick your first workouts and shape your coach. Change any of them later in Profile → Your set-up.
              </Text>
            </Card>
          </View>
        )}

        {step === 1 && (
          <View style={{ gap: space(5) }}>
            <Eyebrow>Step 2 of 4 · Goals</Eyebrow>
            <Display>
              What are we <Italic>working toward?</Italic>
            </Display>
            <Body muted>Pick everything that applies. Your coach will balance them.</Body>
            <Row gap={2} style={{ flexWrap: 'wrap' }}>
              {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => (
                <Chip key={g} label={GOAL_LABEL[g]} active={goals.includes(g)} onPress={() => toggleGoal(g)} />
              ))}
            </Row>
            {goals.length ? <Text style={label}>{goals.length} selected</Text> : null}
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: space(5) }}>
            <Eyebrow>Step 3 of 4 · Body</Eyebrow>
            <Display>
              A little <Italic>about you.</Italic>
            </Display>
            <Row gap={2}>
              <Chip label="lb · ft/in" active={units === 'us'} onPress={() => setUnits('us')} />
              <Chip label="kg · cm" active={units === 'metric'} onPress={() => setUnits('metric')} />
            </Row>
            {units === 'us' ? (
              <Row>
                <Field
                  style={{ flex: 1 }}
                  label="Height"
                  value={ft}
                  onChangeText={setFt}
                  keyboardType="number-pad"
                  placeholder="5"
                  suffix="ft"
                />
                <Field
                  style={{ flex: 1 }}
                  label=" "
                  value={inch}
                  onChangeText={setInch}
                  keyboardType="number-pad"
                  placeholder="5"
                  suffix="in"
                />
              </Row>
            ) : (
              <Field label="Height" value={cm} onChangeText={setCm} keyboardType="decimal-pad" placeholder="165" suffix="cm" />
            )}
            <Row>
              <Field
                style={{ flex: 1 }}
                label="Current weight"
                value={weight}
                onChangeText={setWeight}
                keyboardType="decimal-pad"
                suffix={weightLabel(units)}
              />
              <Field
                style={{ flex: 1 }}
                label="Goal weight"
                value={goalWeight}
                onChangeText={setGoalWeight}
                keyboardType="decimal-pad"
                suffix={weightLabel(units)}
              />
            </Row>
            <View style={{ gap: space(2) }}>
              <Text style={label}>Gender · optional</Text>
              <Row gap={2} style={{ flexWrap: 'wrap' }}>
                {SEX_OPTIONS.map((o) => (
                  <Chip
                    key={o.value}
                    label={o.label}
                    active={sex === o.value}
                    onPress={() => setSex(sex === o.value ? undefined : o.value)}
                  />
                ))}
              </Row>
            </View>
            <Field
              label="Birth year · optional"
              value={birthYear}
              onChangeText={setBirthYear}
              keyboardType="number-pad"
              placeholder="1998"
            />
          </View>
        )}

        {step === 3 && (
          <View style={{ gap: space(5) }}>
            <Eyebrow>Step 4 of 4 · Training</Eyebrow>
            <Display>
              How do you <Italic>like to move?</Italic>
            </Display>
            <Text style={label}>Experience</Text>
            <Row gap={2}>
              {(['beginner', 'intermediate', 'advanced'] as Experience[]).map((e) => (
                <Chip key={e} label={e[0].toUpperCase() + e.slice(1)} active={experience === e} onPress={() => setExperience(e)} />
              ))}
            </Row>
            <Text style={label}>Days per week</Text>
            <Row gap={2}>
              {[2, 3, 4, 5, 6].map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setDays(d)}
                  style={[dayDot, days === d && { backgroundColor: colors.burgundy, borderColor: 'rgba(216,193,166,0.45)' }]}
                >
                  <Text style={{ color: colors.cream, fontFamily: fonts.bodyMedium }}>{d}</Text>
                </Pressable>
              ))}
            </Row>
            <Field
              label="Equipment you have"
              value={equipment}
              onChangeText={setEquipment}
              placeholder="Full gym, reformer, home dumbbells…"
            />
            <Field
              label="Injuries or preferences · optional"
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g. sensitive knees, love hip thrusts, hate burpees"
              multiline
            />
            <Text style={label}>Daily step goal</Text>
            <Row gap={2} style={{ flexWrap: 'wrap' }}>
              {STEP_GOALS.map((v) => (
                <Chip
                  key={v}
                  label={Number(v).toLocaleString()}
                  active={!ownSteps && stepGoal === v}
                  onPress={() => {
                    setOwnSteps(false);
                    setStepGoal(v);
                  }}
                />
              ))}
              <Chip label="Own" active={ownSteps} onPress={() => setOwnSteps(true)} />
            </Row>
            {ownSteps ? (
              <Field label="Your step goal" value={stepGoal} onChangeText={setStepGoal} keyboardType="number-pad" suffix="steps" />
            ) : null}
            <Body muted style={{ fontSize: 13 }}>
              Start where you are. Your coach raises it as you get consistent.
            </Body>
          </View>
        )}

        <Row gap={3} style={{ marginTop: space(10) }}>
          {step > 0 ? <Button title="Back" variant="secondary" onPress={() => setStep(step - 1)} /> : null}
          <Button
            style={{ flex: 1 }}
            title={step === STEPS - 1 ? 'Enter rep.' : 'Continue'}
            disabled={!canNext}
            onPress={() => (step === STEPS - 1 ? finish() : setStep(step + 1))}
          />
        </Row>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const label = { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 } as const;
const dayDot = {
  width: 48,
  height: 48,
  borderRadius: 24,
  borderWidth: 1,
  borderColor: colors.line,
  backgroundColor: colors.bgRaised,
  alignItems: 'center',
  justifyContent: 'center',
} as const;
