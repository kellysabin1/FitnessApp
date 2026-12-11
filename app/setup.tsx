// Your set-up: every onboarding answer in one place. Tap a row to change just that answer, right there.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Chip, Eyebrow, Field, Icon, Row, Screen } from '@/src/components/ui';
import { latestBody } from '@/src/stats';
import { Experience, Goal, GOAL_LABEL, SEX_OPTIONS, todayKey, useStore } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';
import { cmToFtIn, ftInToCm, inputToKg, kgToInput, weightLabel } from '@/src/units';

const EXPERIENCE: Experience[] = ['beginner', 'intermediate', 'advanced'];
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

export default function YourSetup() {
  const s = useStore();
  const p = s.profile;
  const u = s.units;
  const [open, setOpen] = useState<string | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const toggle = (k: string) => setOpen((cur) => (cur === k ? null : k));

  const h = p.heightCm ? cmToFtIn(p.heightCm) : undefined;
  const heightText = p.heightCm ? (u === 'us' ? `${h!.ft} ft ${h!.inch} in` : `${Math.round(p.heightCm)} cm`) : 'Not set';
  const w = latestBody(s.body, 'weightKg')?.weightKg;
  const weightText = w ? `${kgToInput(w, u)} ${weightLabel(u)}` : '';
  const toggleGoal = (g: Goal) => s.updateProfile({ goals: p.goals.includes(g) ? p.goals.filter((x) => x !== g) : [...p.goals, g] });

  const item = (key: string, label: string, value: string, editor: React.ReactNode, first = false) => (
    <SetupRow key={key} label={label} value={value} open={open === key} onToggle={() => toggle(key)} first={first}>
      {editor}
    </SetupRow>
  );

  return (
    <Screen padTop={false} contentStyle={{ gap: space(3) }}>
      <Card tone="bone" style={{ gap: space(3) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.boneTitle}>Goals</Text>
          <Pressable onPress={() => setGoalsOpen((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit goals">
            <Text style={styles.boneEdit}>{goalsOpen ? 'Done' : 'Edit ›'}</Text>
          </Pressable>
        </Row>
        <Row gap={2} style={{ flexWrap: 'wrap' }}>
          {goalsOpen ? (
            (Object.keys(GOAL_LABEL) as Goal[]).map((g) => (
              <Chip key={g} label={GOAL_LABEL[g]} active={p.goals.includes(g)} onPress={() => toggleGoal(g)} />
            ))
          ) : p.goals.length ? (
            p.goals.map((g) => (
              <View key={g} style={styles.goalPill}>
                <Text style={styles.goalPillText}>{GOAL_LABEL[g]}</Text>
              </View>
            ))
          ) : (
            <Text style={[styles.boneEdit, { color: colors.onBone }]}>Pick at least one goal so your plan fits.</Text>
          )}
        </Row>
      </Card>

      <Group title="Training">
        {item(
          'exp',
          'Experience',
          cap(p.experience),
          <Row gap={2} style={{ flexWrap: 'wrap' }}>
            {EXPERIENCE.map((e) => (
              <Chip key={e} label={cap(e)} active={p.experience === e} onPress={() => s.updateProfile({ experience: e })} />
            ))}
          </Row>,
          true,
        )}
        {item(
          'days',
          'Days per week',
          String(p.daysPerWeek),
          <Row gap={2}>
            {[2, 3, 4, 5, 6].map((d) => (
              <Chip key={d} label={String(d)} active={p.daysPerWeek === d} onPress={() => s.updateProfile({ daysPerWeek: d })} />
            ))}
          </Row>,
        )}
        {item(
          'equip',
          'Equipment',
          p.equipment.trim() || 'Not set',
          <Field label="Equipment" value={p.equipment} onChangeText={(equipment) => s.updateProfile({ equipment })} />,
        )}
        {item(
          'notes',
          'Injuries & likes',
          p.notes.trim() || 'None',
          <Field label="Injuries & preferences" value={p.notes} onChangeText={(notes) => s.updateProfile({ notes })} multiline />,
        )}
      </Group>

      <Group title="Body">
        {item(
          'hw',
          'Height · weight',
          weightText ? `${heightText} · ${weightText}` : heightText,
          <View style={{ gap: space(3) }}>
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
              label="Weight today"
              suffix={weightLabel(u)}
              value={w ? kgToInput(w, u) : ''}
              onCommit={(v) => {
                const kg = inputToKg(v, u);
                if (kg && kg !== w) s.addBody({ date: todayKey(), weightKg: kg });
              }}
            />
          </View>,
          true,
        )}
        {item(
          'goalw',
          'Goal weight',
          p.goalWeightKg ? `${kgToInput(p.goalWeightKg, u)} ${weightLabel(u)}` : 'Not set',
          <NumField
            label="Goal weight"
            suffix={weightLabel(u)}
            value={kgToInput(p.goalWeightKg, u)}
            onCommit={(v) => s.updateProfile({ goalWeightKg: inputToKg(v, u) })}
          />,
        )}
        {item(
          'sex',
          'Gender',
          SEX_OPTIONS.find((o) => o.value === p.sex)?.label ?? 'Not set',
          <Row gap={2}>
            {SEX_OPTIONS.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                active={p.sex === o.value}
                onPress={() => s.updateProfile({ sex: p.sex === o.value ? undefined : o.value })}
              />
            ))}
          </Row>,
        )}
        {item(
          'born',
          'Birth year',
          p.birthYear ? String(p.birthYear) : 'Not set',
          <NumField
            label="Birth year"
            value={p.birthYear ? String(p.birthYear) : ''}
            onCommit={(v) => s.updateProfile({ birthYear: parseInt(v) || undefined })}
          />,
        )}
      </Group>

      <Group title="Daily">
        {item(
          'steps',
          'Step goal',
          p.stepGoal.toLocaleString(),
          <NumField
            label="Daily step goal"
            suffix="steps"
            value={String(p.stepGoal)}
            onCommit={(v) => s.updateProfile({ stepGoal: parseInt(v) || p.stepGoal })}
          />,
          true,
        )}
        {item(
          'units',
          'Units',
          u === 'us' ? 'lb · ft/in' : 'kg · cm',
          <Row gap={2}>
            <Chip label="lb · ft/in" active={u === 'us'} onPress={() => s.set({ units: 'us' })} />
            <Chip label="kg · cm" active={u === 'metric'} onPress={() => s.set({ units: 'metric' })} />
          </Row>,
        )}
      </Group>

      <Pressable
        accessibilityRole="link"
        style={{ alignSelf: 'center', marginTop: space(4), padding: space(2) }}
        onPress={() => {
          s.set({ onboarded: false });
          router.replace('/onboarding');
        }}
      >
        <Text style={styles.redo}>Start the full set-up over</Text>
      </Pressable>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space(2), marginTop: space(3) }}>
      <Eyebrow>{title}</Eyebrow>
      <Card style={{ paddingVertical: space(1) }}>{children}</Card>
    </View>
  );
}

function SetupRow({
  label,
  value,
  open,
  onToggle,
  first,
  children,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.row, !first && styles.rowLine]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onToggle}>
        <Row style={{ justifyContent: 'space-between', gap: space(3) }}>
          <Text style={styles.rowLabel}>{label}</Text>
          {open ? (
            <Text style={styles.done}>Done</Text>
          ) : (
            <Row gap={1} style={{ flexShrink: 1 }}>
              <Text style={styles.rowValue} numberOfLines={1}>
                {value}
              </Text>
              <Icon name="chevron-forward" size={14} color={colors.textMuted} />
            </Row>
          )}
        </Row>
      </Pressable>
      {open ? <View style={{ marginTop: space(3) }}>{children}</View> : null}
    </View>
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

const styles = StyleSheet.create({
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onBone },
  boneEdit: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onBoneMuted },
  goalPill: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: space(3), paddingVertical: space(1.5) },
  goalPillText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream },
  row: { paddingVertical: space(3.5) },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.textMuted },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.text, flexShrink: 1, textAlign: 'right' },
  done: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream, textDecorationLine: 'underline' },
  redo: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted, textDecorationLine: 'underline' },
});
