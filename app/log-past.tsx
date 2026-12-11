import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Chip, Field, Icon, Row, Screen } from '@/src/components/ui';
import { isFuture, When, WhenPicker } from '@/src/components/WhenPicker';
import { addPlannedExercises } from '@/src/splits';
import { todayKey, useStore } from '@/src/store';
import { TEMPLATES } from '@/src/templates';
import { colors, fonts, space } from '@/src/theme';
import { upNext } from '@/src/training';
import { addExercisesByName } from '@/src/workoutActions';
import { type PlanItem, runningPlanItems } from '@/src/social/api';

/** Default: this morning if it's afternoon or later, otherwise an hour ago. */
function defaultWhen(): When {
  const d = new Date();
  if (d.getHours() >= 12) {
    d.setHours(9, 0, 0, 0);
  } else {
    d.setHours(Math.max(0, d.getHours() - 1), 0, 0, 0);
  }
  return { start: d, durationMin: 45 };
}

type Choice =
  { kind: 'split' } | { kind: 'plan'; item: PlanItem } | { kind: 'recent' } | { kind: 'template'; title: string } | { kind: 'blank' };

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function LogPastWorkout() {
  const logPast = useStore((s) => s.logPastWorkout);
  const update = useStore((s) => s.updateWorkout);
  const workouts = useStore((s) => s.workouts);
  const split = useStore((s) => s.splits.find((x) => x.id === s.activeSplitId));
  const nxt = split ? upNext(split, workouts) : undefined;
  const recent = workouts.find((w) => w.finishedAt && w.exercises.length);
  const [when, setWhen] = useState<When>(defaultWhen);
  const [planItems, setPlanItems] = useState<{ challenge: string; item: PlanItem }[]>([]);
  const [choice, setChoice] = useState<Choice>(nxt ? { kind: 'split' } : { kind: 'blank' });
  const [showTemplates, setShowTemplates] = useState(false);
  const [name, setName] = useState('');
  const day = todayKey(when.start);

  // Plan workouts from challenges running on the chosen day
  useEffect(() => {
    runningPlanItems(day)
      .then(setPlanItems)
      .catch(() => setPlanItems([]));
  }, [day]);

  const title =
    choice.kind === 'split'
      ? nxt!.workout.title
      : choice.kind === 'plan'
        ? choice.item.title
        : choice.kind === 'recent'
          ? recent!.title
          : choice.kind === 'template'
            ? choice.title
            : name.trim() || 'Workout';

  const save = () => {
    const id = logPast(title, when.start, when.durationMin, choice.kind === 'plan' ? choice.item.title : undefined);
    if (choice.kind === 'split' && split && nxt) {
      update(id, (w) => ({ ...w, splitId: split.id, splitWorkoutId: nxt.workout.id }));
      addPlannedExercises(id, nxt.workout.exercises);
    } else if (choice.kind === 'plan') addExercisesByName(id, choice.item.exercises);
    else if (choice.kind === 'recent' && recent)
      addExercisesByName(
        id,
        recent.exercises.map((e) => e.name),
      );
    else if (choice.kind === 'template') addExercisesByName(id, TEMPLATES.find((x) => x.title === choice.title)?.exercises ?? []);
    router.replace({ pathname: '/workout/[id]', params: { id, logged: '1' } });
  };

  return (
    <Screen padTop={false} contentStyle={{ gap: space(5), paddingBottom: space(16) }}>
      <WhenPicker value={when} onChange={setWhen} />

      <View style={{ gap: space(3) }}>
        <Text style={label}>What did you do?</Text>
        {split && nxt ? (
          <BoneChoice
            eyebrow="Your split · was up next"
            title={nxt.workout.title}
            sub={`Counts toward ${split.name}`}
            selected={choice.kind === 'split'}
            onPress={() => setChoice({ kind: 'split' })}
          />
        ) : null}
        {planItems.map(({ challenge, item }) => (
          <BoneChoice
            key={`${challenge}:${item.title}`}
            eyebrow="From your challenge"
            title={item.title}
            sub={`Counts toward ${challenge}`}
            selected={choice.kind === 'plan' && choice.item.title === item.title}
            onPress={() => setChoice({ kind: 'plan', item })}
          />
        ))}
        <Card style={{ padding: 0 }}>
          {recent ? (
            <ChoiceRow
              title={`Recent: ${recent.title}`}
              sub={`Last done ${shortDate(recent.startedAt)} · ${recent.exercises.length} exercise${recent.exercises.length === 1 ? '' : 's'}`}
              selected={choice.kind === 'recent'}
              onPress={() => setChoice({ kind: 'recent' })}
            />
          ) : null}
          <ChoiceRow
            title={choice.kind === 'template' ? choice.title : 'A starter or template'}
            sub={TEMPLATES.map((t) => t.title).join(', ')}
            selected={choice.kind === 'template'}
            line={!!recent}
            onPress={() => setShowTemplates((v) => !v)}
          />
          {showTemplates ? (
            <Row gap={2} style={{ flexWrap: 'wrap', paddingHorizontal: space(4), paddingBottom: space(3) }}>
              {TEMPLATES.map((t) => (
                <Chip
                  key={t.title}
                  label={t.title}
                  active={choice.kind === 'template' && choice.title === t.title}
                  onPress={() => {
                    setChoice({ kind: 'template', title: t.title });
                    setShowTemplates(false);
                  }}
                />
              ))}
            </Row>
          ) : null}
          <ChoiceRow
            title="Start blank"
            sub="Name it and add exercises"
            selected={choice.kind === 'blank'}
            line
            onPress={() => setChoice({ kind: 'blank' })}
          />
        </Card>
        {choice.kind === 'blank' ? <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Morning glutes" /> : null}
      </View>

      <Button title="Next: check off your sets" variant="accent" disabled={isFuture(when)} onPress={save} />
    </Screen>
  );
}

function BoneChoice({
  eyebrow,
  title,
  sub,
  selected,
  onPress,
}: {
  eyebrow: string;
  title: string;
  sub: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title}>
      <Card tone={selected ? 'bone' : 'default'}>
        <Row>
          <View style={{ flex: 1 }}>
            <Text style={[styles.eyebrow, selected && { color: colors.onBoneMuted }]}>{eyebrow.toUpperCase()}</Text>
            <Text style={[styles.boneTitle, selected && { color: colors.onBone }]}>{title}</Text>
            <Text style={[styles.sub, selected && { color: colors.onBoneMuted }]}>{sub}</Text>
          </View>
          {selected ? <Icon name="checkmark" size={18} color={colors.onBone} /> : null}
        </Row>
      </Card>
    </Pressable>
  );
}

function ChoiceRow({
  title,
  sub,
  selected,
  line,
  onPress,
}: {
  title: string;
  sub: string;
  selected: boolean;
  line?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.row, line && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }]}
    >
      <Row>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <Icon name={selected ? 'checkmark' : 'chevron-forward'} size={16} color={selected ? colors.latte : colors.textMuted} />
      </Row>
    </Pressable>
  );
}

const label = { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 } as const;

const styles = StyleSheet.create({
  eyebrow: { fontFamily: fonts.bodyMedium, fontSize: 10, letterSpacing: 1.4, color: colors.textMuted },
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.cream, marginTop: 2 },
  sub: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  row: { paddingHorizontal: space(4), paddingVertical: space(3.5) },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.cream },
});
