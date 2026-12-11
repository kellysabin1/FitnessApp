import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ShareSplitCard } from '@/src/components/ShareSplitCard';
import { SplitWorkoutEditor } from '@/src/components/SplitWorkoutEditor';
import { Dictate } from '@/src/components/VoiceButton';
import { Body, Button, Card, Eyebrow, H2, Icon, Row, Screen } from '@/src/components/ui';
import { startSplitWorkout } from '@/src/splits';
import { plannedMinutes } from '@/src/starters';
import { trainedDaysThisWeek, workoutsThisWeek } from '@/src/stats';
import { uid, useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { type SplitWorkout, upNext } from '@/src/training';

const SOURCE_LABEL = {
  custom: 'Your split',
  ai: 'Built by your coach',
  template: 'Ready-made split',
  coach: 'Saved from your coach',
  shared: 'From a friend',
} as const;

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function SplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const split = useStore((s) => s.splits.find((x) => x.id === id));
  const activeId = useStore((s) => s.activeSplitId);
  const workouts = useStore((s) => s.workouts);
  const saveSplit = useStore((s) => s.saveSplit);
  const deleteSplit = useStore((s) => s.deleteSplit);
  const setActive = useStore((s) => s.setActiveSplit);
  const [editing, setEditing] = useState<string | null>(null); // workout id or 'new'
  const [open, setOpen] = useState<string | null>(null); // expanded row
  const [sharing, setSharing] = useState(false);

  if (!split) {
    return (
      <Screen padTop={false}>
        <Body muted>This split no longer exists.</Body>
      </Screen>
    );
  }

  const active = split.id === activeId;
  const nxt = upNext(split, workouts);
  const setWorkouts = (ws: SplitWorkout[]) => saveSplit({ ...split, workouts: ws });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= split.workouts.length) return;
    const n = [...split.workouts];
    [n[i], n[j]] = [n[j], n[i]];
    setWorkouts(n);
  };
  const minutes = (w: SplitWorkout) => plannedMinutes(w.title, w.exercises.length, workouts);
  const lastDone = (w: SplitWorkout) =>
    workouts.find((x) => x.finishedAt && (x.splitWorkoutId === w.id || x.title.trim().toLowerCase() === w.title.trim().toLowerCase()))
      ?.startedAt;
  const days = trainedDaysThisWeek(workouts);
  const today = (new Date().getDay() + 6) % 7;
  const weekDone = workoutsThisWeek(workouts);

  const confirm = (title: string, msg: string, action: string, go: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${msg}`)) go();
    } else
      Alert.alert(title, msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: action, style: 'destructive', onPress: go },
      ]);
  };

  const status = (i: number) => {
    if (!active || !nxt) return '';
    if (i === nxt.index) return 'Up next';
    return i < nxt.index ? '✓ Done' : 'Then';
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <Pressable
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Delete split"
              onPress={() =>
                confirm(
                  'Delete this split?',
                  `“${split.name}” and its workouts will be removed. Your logged workouts stay.`,
                  'Delete',
                  () => {
                    deleteSplit(split.id);
                    router.back();
                  },
                )
              }
            >
              <Icon name="trash-outline" color={colors.textMuted} />
            </Pressable>
          ),
        }}
      />
      <Screen padTop={false}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Eyebrow>
            {split.source === 'shared' && split.sharedBy ? `From @${split.sharedBy}` : active ? 'Active split' : SOURCE_LABEL[split.source]}
          </Eyebrow>
          <Pressable onPress={() => setSharing((v) => !v)} hitSlop={10} accessibilityRole="button">
            <Text style={styles.link}>{sharing ? 'Close' : 'Share'}</Text>
          </Pressable>
        </Row>
        <Row gap={2}>
          <TextInput
            value={split.name}
            onChangeText={(name) => saveSplit({ ...split, name })}
            style={styles.name}
            accessibilityLabel="Split name"
          />
          <Dictate
            onText={(spoken) => saveSplit({ ...split, name: spoken.trim().replace(/^./, (c) => c.toUpperCase()) })}
            label="the split name"
          />
        </Row>
        {split.notes ? (
          <Body muted style={{ fontSize: 14, marginTop: space(1) }}>
            {split.notes}
          </Body>
        ) : null}

        {active ? (
          <Row gap={2} style={{ marginTop: space(3) }}>
            {DAYS.map((d, i) => (
              <View
                key={i}
                style={[styles.dot, days[i] && styles.dotDone, !days[i] && i === today && styles.dotToday]}
                accessibilityLabel={days[i] ? 'Trained' : undefined}
              >
                <Text style={[styles.dotText, days[i] && { color: colors.onBone }]}>{d}</Text>
              </View>
            ))}
            <Text style={styles.weekText}>{`${weekDone} of ${split.workouts.length} this week`}</Text>
          </Row>
        ) : null}

        {sharing ? <ShareSplitCard split={split} /> : null}

        {active && nxt ? (
          <Card tone="bone" style={{ marginTop: space(4), gap: space(2) }}>
            <Eyebrow>{`Up next · ${nxt.index + 1} of ${split.workouts.length}`}</Eyebrow>
            <Text style={[styles.upTitle]}>{nxt.workout.title}</Text>
            <Body muted style={{ fontSize: 13 }}>
              {[
                `${nxt.workout.exercises.length} exercise${nxt.workout.exercises.length === 1 ? '' : 's'}`,
                `about ${minutes(nxt.workout)} min`,
                lastDone(nxt.workout) ? `last done ${shortDate(lastDone(nxt.workout)!)}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Body>
            <Button
              title="Start workout"
              style={{ marginTop: space(2) }}
              onPress={() => router.push(`/workout/${startSplitWorkout(split, nxt.workout)}`)}
            />
          </Card>
        ) : !active ? (
          <Card style={{ marginTop: space(4), gap: space(2) }}>
            <Body muted style={{ fontSize: 13 }}>
              Make it active to see “Up next” on Today and Train.
            </Body>
            <Button
              small
              title="Make this my active split"
              icon="checkmark"
              onPress={() => setActive(split.id)}
              disabled={!split.workouts.length}
            />
          </Card>
        ) : null}

        <Row style={{ justifyContent: 'space-between', marginTop: space(7), marginBottom: space(3) }}>
          <H2>Workouts</H2>
        </Row>
        <Card style={{ padding: 0 }}>
          {split.workouts.map((w, i) => {
            const isOpen = open === w.id;
            return (
              <View key={w.id} style={[styles.row, i > 0 && styles.rowLine]}>
                {editing === w.id ? (
                  <SplitWorkoutEditor
                    initial={w}
                    onCancel={() => setEditing(null)}
                    onSave={(nw) => {
                      setWorkouts(split.workouts.map((x) => (x.id === w.id ? nw : x)));
                      setEditing(null);
                    }}
                  />
                ) : (
                  <>
                    <Pressable
                      onPress={() => setOpen(isOpen ? null : w.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${w.title}, ${isOpen ? 'hide' : 'show'} exercises`}
                    >
                      <Row style={{ justifyContent: 'space-between' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{w.title}</Text>
                          <Text style={styles.rowMeta}>
                            {`${w.focus ? w.focus : `${w.exercises.length} exercise${w.exercises.length === 1 ? '' : 's'}`} · ${minutes(w)} min`}
                          </Text>
                        </View>
                        <Text style={[styles.status, status(i) === 'Up next' && { color: colors.cream }]}>{status(i)}</Text>
                      </Row>
                    </Pressable>
                    {isOpen ? (
                      <View style={{ marginTop: space(2), gap: 2 }}>
                        {w.exercises.map((e, k) => (
                          <Text key={k} style={styles.exercise}>
                            {e.name}
                            {e.sets ? <Text style={{ color: colors.textFaint }}>{`  ${e.sets} × ${e.reps ?? ''}`}</Text> : null}
                          </Text>
                        ))}
                        <Row gap={2} style={{ marginTop: space(3) }}>
                          <Button
                            small
                            title="Start"
                            icon="play"
                            style={{ flex: 1 }}
                            onPress={() => router.push(`/workout/${startSplitWorkout(split, w)}`)}
                          />
                          <Button small variant="secondary" title="Edit" onPress={() => setEditing(w.id)} />
                          <Pressable
                            onPress={() => move(i, -1)}
                            hitSlop={8}
                            accessibilityLabel={`Move ${w.title} up`}
                            style={{ padding: space(1) }}
                          >
                            <Icon name="arrow-up" size={16} color={i ? colors.textMuted : colors.line} />
                          </Pressable>
                          <Pressable
                            onPress={() => move(i, 1)}
                            hitSlop={8}
                            accessibilityLabel={`Move ${w.title} down`}
                            style={{ padding: space(1) }}
                          >
                            <Icon name="arrow-down" size={16} color={i < split.workouts.length - 1 ? colors.textMuted : colors.line} />
                          </Pressable>
                          <Pressable
                            hitSlop={8}
                            accessibilityLabel={`Remove ${w.title}`}
                            onPress={() =>
                              confirm('Remove this workout?', w.title, 'Remove', () =>
                                setWorkouts(split.workouts.filter((x) => x.id !== w.id)),
                              )
                            }
                            style={{ padding: space(1) }}
                          >
                            <Icon name="close" size={18} color={colors.textMuted} />
                          </Pressable>
                        </Row>
                      </View>
                    ) : null}
                  </>
                )}
              </View>
            );
          })}
        </Card>
        <View style={{ marginTop: space(3) }}>
          {editing === 'new' ? (
            <SplitWorkoutEditor
              initial={{ id: uid(), title: '', exercises: [] }}
              onCancel={() => setEditing(null)}
              onSave={(nw) => {
                setWorkouts([...split.workouts, nw]);
                setEditing(null);
              }}
            />
          ) : (
            <Button title="Add a workout" icon="add" variant="secondary" onPress={() => setEditing('new')} />
          )}
        </View>
        <Text style={styles.foot}>Tap a workout to edit or reorder it. Missed a day? The next one waits for you.</Text>
        {active ? (
          <Button
            small
            variant="ghost"
            title="Stop using this split"
            style={{ marginTop: space(2) }}
            onPress={() => setActive(undefined)}
          />
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  link: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte, textDecorationLine: 'underline' },
  name: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.cream,
    flex: 1,
    padding: 0,
    marginTop: space(1),
    outlineStyle: 'none' as never,
  },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.latte },
  dotToday: { borderWidth: 1, borderColor: colors.latte },
  dotText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.textMuted },
  weekText: { flex: 1, textAlign: 'right', fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  upTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.onBone },
  row: { paddingHorizontal: space(4), paddingVertical: space(3.5) },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.cream },
  rowMeta: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  status: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginLeft: space(2) },
  exercise: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  foot: { fontFamily: fonts.body, fontSize: 12, color: colors.textFaint, textAlign: 'center', marginTop: space(4) },
});
