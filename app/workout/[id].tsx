import { type NativeStackNavigationProp, router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, Eyebrow, Icon, Row, Screen, tap } from '@/src/components/ui';
import { CATEGORY_LABEL } from '@/src/exercises';
import { When, WhenPicker } from '@/src/components/WhenPicker';
import { beats, isWorkingSet, nextSetKind, previousSession, setsDone, whenLabel, workoutDurationMin } from '@/src/stats';
import { displayWeight, inputToKg, kgToInput, Units, weightLabel } from '@/src/units';
import { afterWorkoutSaved } from '@/src/social/after';
import { removeWorkoutPosts } from '@/src/social/api';
import { SetEntry, uid, useStore, WorkoutExercise } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';
import { Dictate } from '@/src/components/VoiceButton';
import { appendDictation } from '@/src/voice';
import { VoiceLog } from '@/src/components/VoiceLog';

export default function WorkoutScreen() {
  const { id, logged } = useLocalSearchParams<{ id: string; logged?: string }>();
  const w = useStore((s) => s.workouts.find((x) => x.id === id));
  const units = useStore((s) => s.units);
  const allWorkouts = useStore((s) => s.workouts);
  const update = useStore((s) => s.updateWorkout);
  const finishWorkout = useStore((s) => s.finishWorkout);
  const deleteWorkout = useStore((s) => s.deleteWorkout);
  const [finishing, setFinishing] = useState(false);
  const [mood, setMood] = useState(4);
  const [editingWhen, setEditingWhen] = useState(false);
  const elapsed = useElapsed(w?.startedAt, w?.finishedAt);

  // A past workout only counts once it has a completed set: leaving one without any discards it
  // (otherwise an empty "workout" would sit in your history and score challenge points). Leaving one
  // that has sets with Back instead of Save still saves and shares it.
  const saved = useRef(false);
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  useEffect(() => {
    // 'removed' fires only when the screen really closes (not on a dev-mode remount)
    const unsubscribe = navigation.addListener('removed', () => {
      if (!logged || saved.current) return;
      const cur = useStore.getState().workouts.find((x) => x.id === id);
      if (!cur?.finishedAt) return;
      if (setsDone(cur) === 0) useStore.getState().deleteWorkout(cur.id);
      else afterWorkoutSaved(cur.id, { announce: true });
    });
    // the event arrives after this cleanup runs, so unsubscribe a moment later
    return () => queueMicrotask(unsubscribe);
  }, [navigation, id, logged]);

  if (!w) {
    return (
      <Screen padTop={false}>
        <Body muted>This workout no longer exists.</Body>
      </Screen>
    );
  }

  const isDone = !!w.finishedAt;

  // Supersets: exercises sharing a supersetId, lettered A, B… in the order they appear (groups of 2+ only).
  const supersetLetters = new Map<string, string>();
  for (const e of w.exercises) {
    if (!e.supersetId || supersetLetters.has(e.supersetId)) continue;
    if (w.exercises.filter((x) => x.supersetId === e.supersetId).length < 2) continue;
    supersetLetters.set(e.supersetId, String.fromCharCode(65 + supersetLetters.size));
  }
  /** Link exercise i with the next one (joining its superset), or unlink them. */
  const toggleSuperset = (i: number) =>
    update(w.id, (cur) => {
      const ex = [...cur.exercises];
      const a = ex[i];
      const b = ex[i + 1];
      if (!a || !b) return cur;
      if (a.supersetId && a.supersetId === b.supersetId) {
        // unlink: everything after i starts a new group (or none if it's alone)
        const old = a.supersetId;
        const fresh = uid();
        for (let k = i + 1; k < ex.length && ex[k].supersetId === old; k++) ex[k] = { ...ex[k], supersetId: fresh };
      } else {
        const id = a.supersetId ?? b.supersetId ?? uid();
        ex[i] = { ...a, supersetId: id };
        ex[i + 1] = { ...b, supersetId: id };
      }
      // tidy: a "group" of one isn't a superset
      const size = (id?: string) => (id ? ex.filter((x) => x.supersetId === id).length : 0);
      return { ...cur, exercises: ex.map((x) => (x.supersetId && size(x.supersetId) < 2 ? { ...x, supersetId: undefined } : x)) };
    });
  const hasSet = setsDone(w) > 0;
  const needSet = (
    <Body muted style={{ fontSize: 13, textAlign: 'center', marginTop: space(2) }}>
      {isDone && logged
        ? 'Add at least one completed set to save — leaving without one discards this workout.'
        : isDone
          ? 'A workout needs at least one completed set — tick one off, or delete it with the bin icon.'
          : 'Tick off at least one set to finish — or delete this workout with the bin icon.'}
    </Body>
  );
  const setEx = (exId: string, fn: (e: WorkoutExercise) => WorkoutExercise) =>
    update(w.id, (cur) => ({ ...cur, exercises: cur.exercises.map((e) => (e.id === exId ? fn(e) : e)) }));

  const confirmDelete = () => {
    const doDelete = () => {
      saved.current = true; // nothing left to save or discard
      deleteWorkout(w.id);
      removeWorkoutPosts(w.id).catch(() => {});
      router.back();
    };
    if (Platform.OS === 'web') {
      if (confirm('Delete this workout?')) doDelete();
    } else {
      Alert.alert('Delete workout?', 'This can’t be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: isDone ? 'Workout' : elapsed,
          headerRight: () => (
            <Pressable onPress={confirmDelete} hitSlop={12} accessibilityRole="button" accessibilityLabel="Delete workout">
              <Icon name="trash-outline" color={colors.textMuted} />
            </Pressable>
          ),
        }}
      />
      <Screen padTop={false}>
        {isDone ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Eyebrow>{`${whenLabel(w.startedAt)} · ${workoutDurationMin(w)} min`}</Eyebrow>
            <Pressable onPress={() => setEditingWhen((v) => !v)} hitSlop={10}>
              <Text style={styles.link}>{editingWhen ? 'Done' : 'Change'}</Text>
            </Pressable>
          </Row>
        ) : (
          <Eyebrow>In session</Eyebrow>
        )}
        {isDone && editingWhen ? (
          <Card style={{ marginTop: space(3) }}>
            <WhenPicker
              value={{ start: new Date(w.startedAt), durationMin: workoutDurationMin(w) }}
              onChange={(v: When) =>
                update(w.id, (cur) => ({
                  ...cur,
                  startedAt: v.start.toISOString(),
                  finishedAt: new Date(+v.start + v.durationMin * 60000).toISOString(),
                }))
              }
            />
          </Card>
        ) : null}
        <Row gap={2}>
          <TextInput
            value={w.title}
            onChangeText={(title) => update(w.id, (cur) => ({ ...cur, title }))}
            style={[styles.title, { flex: 1 }]}
            placeholderTextColor={colors.textFaint}
            accessibilityLabel="Workout name"
          />
          <Dictate
            onText={(spoken) => update(w.id, (cur) => ({ ...cur, title: spoken.trim().replace(/^./, (c) => c.toUpperCase()) }))}
            label="the workout name"
          />
        </Row>

        {w.exercises.some((e) => e.category !== 'cardio') && !w.exercises.some((e) => e.sets.some((x) => x.warmup || x.type)) ? (
          <Body muted style={{ fontSize: 12, marginTop: space(3) }}>
            Tip: tap a set number to mark it as a warm-up (W), drop set (D) or to failure (F).
          </Body>
        ) : null}
        <View style={{ gap: space(4), marginTop: space(4) }}>
          {w.exercises.map((ex, idx) => (
            <ExerciseCard
              key={ex.id}
              ex={ex}
              superset={supersetLetters.get(ex.supersetId ?? '')}
              linkedToNext={!!ex.supersetId && w.exercises[idx + 1]?.supersetId === ex.supersetId}
              onToggleSuperset={idx < w.exercises.length - 1 ? () => toggleSuperset(idx) : undefined}
              units={units}
              previous={previousSession(allWorkouts, ex.name, w.id)}
              autoDone={isDone}
              onChange={(fn) => setEx(ex.id, fn)}
              onRemove={() => update(w.id, (cur) => ({ ...cur, exercises: cur.exercises.filter((e) => e.id !== ex.id) }))}
            />
          ))}
        </View>

        <Button
          title="Add exercise"
          icon="add"
          variant="secondary"
          style={{ marginTop: space(5) }}
          onPress={() => router.push({ pathname: '/exercise-picker', params: { workoutId: w.id } })}
        />
        {!w.finishedAt ? (
          <View style={{ marginTop: space(3) }}>
            <VoiceLog showOpen={false} />
          </View>
        ) : null}

        <View>
          <TextInput
            value={w.notes ?? ''}
            onChangeText={(notes) => update(w.id, (cur) => ({ ...cur, notes }))}
            placeholder="Notes — how did it feel?"
            placeholderTextColor={colors.textFaint}
            multiline
            style={[styles.notes, { paddingRight: space(12) }]}
            accessibilityLabel="Workout notes"
          />
          <View style={{ position: 'absolute', right: space(2), bottom: space(2) }}>
            <Dictate
              onText={(spoken) => update(w.id, (cur) => ({ ...cur, notes: appendDictation(cur.notes ?? '', spoken) }))}
              label="notes"
            />
          </View>
        </View>

        {isDone ? (
          <Button
            title={logged ? 'Save workout' : 'Done'}
            icon="checkmark"
            style={{ marginTop: space(6) }}
            disabled={!hasSet}
            onPress={() => {
              // logged-after-the-fact workouts get announced to challenges; edits to old ones just sync
              saved.current = true;
              afterWorkoutSaved(w.id, { announce: !!logged });
              router.back();
            }}
          />
        ) : null}

        {!isDone && !finishing && (
          <Button
            title="Finish workout"
            icon="checkmark"
            style={{ marginTop: space(6) }}
            disabled={!hasSet}
            onPress={() => setFinishing(true)}
          />
        )}
        {!hasSet ? needSet : null}

        {finishing && hasSet && (
          <Card style={{ marginTop: space(6), gap: space(4) }}>
            <Text style={styles.cardTitle}>How did that feel?</Text>
            <Row gap={2} style={{ justifyContent: 'space-between' }}>
              {[1, 2, 3, 4, 5].map((m) => (
                <Pressable
                  key={m}
                  onPress={() => {
                    tap();
                    setMood(m);
                  }}
                  style={[styles.mood, mood === m && { backgroundColor: colors.latte, borderColor: colors.latte }]}
                >
                  <Text style={{ fontFamily: fonts.bodyBold, color: mood === m ? colors.bg : colors.cream }}>{m}</Text>
                </Pressable>
              ))}
            </Row>
            <Body muted style={{ fontSize: 12, textAlign: 'center' }}>
              1 = rough · 5 = unstoppable
            </Body>
            <Button
              title="Save workout"
              onPress={() => {
                finishWorkout(w.id, mood);
                afterWorkoutSaved(w.id, { announce: true });
                router.back();
              }}
            />
          </Card>
        )}
      </Screen>
    </>
  );
}

function ExerciseCard({
  ex,
  superset,
  linkedToNext,
  onToggleSuperset,
  units,
  previous,
  autoDone,
  onChange,
  onRemove,
}: {
  ex: WorkoutExercise;
  /** superset letter (A, B…) if this exercise is in one */
  superset?: string;
  /** done back to back with the next exercise */
  linkedToNext?: boolean;
  onToggleSuperset?: () => void;
  units: Units;
  /** Same exercise last time (working sets) — shown for weight × reps comparisons. */
  previous?: { date: string; sets: SetEntry[] };
  /** Past workouts: typing a value marks the set done automatically. */
  autoDone?: boolean;
  onChange: (fn: (e: WorkoutExercise) => WorkoutExercise) => void;
  onRemove: () => void;
}) {
  const cols = columnsFor(ex.kind, units, ex.category === 'cardio');
  const setSet = (i: number, patch: Partial<SetEntry>) =>
    onChange((e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  return (
    <Card style={[{ padding: space(4) }, superset ? { borderLeftWidth: 3, borderLeftColor: colors.latte } : null]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          {superset ? <Text style={styles.superset}>{`Superset ${superset}`}</Text> : null}
          <Text style={styles.cardTitle}>{ex.name}</Text>
          <Text style={styles.meta}>{CATEGORY_LABEL[ex.category]}</Text>
          {previous && (ex.kind === 'weighted' || ex.kind === 'bodyweight') ? (
            <Text style={styles.last} numberOfLines={2}>
              Last time · {new Date(previous.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
              {previous.sets
                .map((p) =>
                  ex.kind === 'weighted' && p.weightKg ? `${displayWeight(p.weightKg, units)}×${p.reps ?? '?'}` : `${p.reps ?? '?'} reps`,
                )
                .join('  ')}
            </Text>
          ) : null}
        </View>
        <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove exercise">
          <Icon name="close" size={18} color={colors.textFaint} />
        </Pressable>
      </Row>

      <Row gap={2} style={{ marginTop: space(3), paddingHorizontal: space(1) }}>
        <Text style={[styles.colHead, { width: 28 }]}>SET</Text>
        {cols.map((c) => (
          <Text key={c.key} style={[styles.colHead, { flex: 1 }]}>
            {c.label}
          </Text>
        ))}
        <View style={{ width: 36 }} />
      </Row>

      {ex.sets.map((set, i) => (
        <Row
          key={i}
          gap={2}
          style={[styles.setRow, set.done && { backgroundColor: set.warmup ? 'rgba(169,155,136,0.12)' : 'rgba(95,99,64,0.28)' }]}
        >
          <Pressable
            onPress={() => {
              tap();
              setSet(i, nextSetKind(set));
            }}
            hitSlop={6}
            accessibilityLabel={
              set.warmup
                ? 'Warm-up set. Tap to make it a drop set'
                : set.type === 'drop'
                  ? 'Drop set. Tap to mark as to failure'
                  : set.type === 'failure'
                    ? 'Set to failure. Tap to make it a working set'
                    : 'Working set. Tap to mark as warm-up'
            }
            style={[styles.setNumWrap, (set.warmup || set.type) && styles.warmupBadge]}
          >
            {(() => {
              const k = ex.sets.slice(0, i + 1).filter(isWorkingSet).length; // working-set number
              const up = isWorkingSet(set) && beats(set, previous?.sets[k - 1]);
              const text = set.warmup ? 'W' : set.type === 'drop' ? 'D' : `${k}${set.type === 'failure' ? 'F' : ''}${up ? '↑' : ''}`;
              return (
                <Text style={[styles.setNum, (set.warmup || set.type === 'drop') && { color: colors.sand }, up && { color: colors.latte }]}>
                  {text}
                </Text>
              );
            })()}
          </Pressable>
          {cols.map((c) => (
            <NumInput
              key={c.key}
              value={c.get(set)}
              onCommit={(v) => setSet(i, { ...c.set(v), ...(autoDone && v.trim() ? { done: true } : {}) })}
              placeholder="—"
            />
          ))}
          <Pressable
            onPress={() => {
              tap();
              setSet(i, { done: !set.done });
            }}
            accessibilityLabel={set.done ? 'Set done. Tap to undo' : 'Mark set done'}
            style={[styles.check, set.done && { backgroundColor: colors.latte, borderColor: colors.latte }]}
          >
            <Icon name="checkmark" size={16} color={set.done ? colors.onBone : colors.textFaint} />
          </Pressable>
        </Row>
      ))}

      <Row style={{ justifyContent: 'space-between', marginTop: space(2) }}>
        <Pressable
          onPress={() =>
            onChange((e) => {
              const last = e.sets[e.sets.length - 1];
              // after a drop set, the next one is usually another drop
              return { ...e, sets: [...e.sets, { ...last, warmup: false, type: last?.type === 'drop' ? 'drop' : undefined, done: false }] };
            })
          }
          style={styles.smallBtn}
        >
          <Text style={styles.smallBtnText}>+ Add set</Text>
        </Pressable>
        {ex.sets.length > 1 ? (
          <Pressable onPress={() => onChange((e) => ({ ...e, sets: e.sets.slice(0, -1) }))} style={styles.smallBtn}>
            <Text style={[styles.smallBtnText, { color: colors.textMuted }]}>Remove set</Text>
          </Pressable>
        ) : null}
      </Row>
      {onToggleSuperset ? (
        <Pressable onPress={onToggleSuperset} style={[styles.smallBtn, { alignSelf: 'flex-start' }]} hitSlop={6}>
          <Text style={[styles.smallBtnText, { color: linkedToNext ? colors.textMuted : colors.latte }]}>
            {linkedToNext ? '⛓ Unlink from next exercise' : '⛓ Superset with next exercise'}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

type Col = { key: string; label: string; get: (s: SetEntry) => string; set: (v: string) => Partial<SetEntry> };
function columnsFor(kind: WorkoutExercise['kind'], units: Units, isCardio: boolean): Col[] {
  const reps: Col = { key: 'reps', label: 'REPS', get: (s) => (s.reps != null ? String(s.reps) : ''), set: (v) => ({ reps: toNum(v) }) };
  const weight: Col = {
    key: 'w',
    label: weightLabel(units).toUpperCase(),
    get: (s) => kgToInput(s.weightKg, units),
    set: (v) => ({ weightKg: inputToKg(v, units) }),
  };
  const mins: Col = {
    key: 'min',
    label: 'MIN',
    get: (s) => (s.seconds != null ? String(Math.round((s.seconds / 60) * 10) / 10) : ''),
    set: (v) => ({ seconds: toNum(v) != null ? Math.round(toNum(v)! * 60) : undefined }),
  };
  const secs: Col = {
    key: 'sec',
    label: 'SEC',
    get: (s) => (s.seconds != null ? String(s.seconds) : ''),
    set: (v) => ({ seconds: toNum(v) }),
  };
  const dist: Col = {
    key: 'd',
    label: units === 'us' ? 'MI' : 'KM',
    get: (s) => (s.distanceKm != null ? String(Math.round((units === 'us' ? s.distanceKm / 1.609344 : s.distanceKm) * 100) / 100) : ''),
    set: (v) => {
      const n = toNum(v);
      return { distanceKm: n == null ? undefined : units === 'us' ? n * 1.609344 : n };
    },
  };
  switch (kind) {
    case 'weighted':
      return [weight, reps];
    case 'bodyweight':
      return [reps];
    case 'timed':
      return [isCardio ? mins : secs];
    case 'distance':
      return [dist, mins];
  }
}

const toNum = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isNaN(n) ? undefined : n;
};

/** Number input that keeps its own text (so "12." doesn't get eaten) and commits on change. */
function NumInput({ value, onCommit, placeholder }: { value: string; onCommit: (v: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value);
  // follow outside changes (e.g. prefill) without clobbering what's being typed — adjust during render, no effect needed
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (toNum(text) !== toNum(value)) setText(value);
  }
  return (
    <TextInput
      value={text}
      onChangeText={(t) => {
        setText(t);
        onCommit(t);
      }}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      style={styles.num}
      selectTextOnFocus
    />
  );
}

function useElapsed(start?: string, end?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  if (!start) return '';
  const ms = (end ? +new Date(end) : now) - +new Date(start);
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 34, color: colors.cream, marginTop: space(1), padding: 0, outlineStyle: 'none' as never },
  cardTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.cream },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.textFaint, marginTop: 2 },
  colHead: { fontFamily: fonts.bodyMedium, fontSize: 10, letterSpacing: 1.2, color: colors.textFaint, textAlign: 'center' },
  setRow: { paddingVertical: space(1.5), paddingHorizontal: space(1), borderRadius: radius.sm, marginTop: space(1) },
  last: { fontFamily: fonts.body, fontSize: 12, color: colors.latteDeep, marginTop: 4 },
  setNumWrap: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  warmupBadge: { borderWidth: 1, borderColor: 'rgba(169,155,136,0.5)' },
  superset: { fontFamily: fonts.bodyMedium, fontSize: 10, letterSpacing: 1.4, color: colors.latte, marginBottom: 2 },
  setNum: { fontFamily: fonts.bodyBold, color: colors.textMuted, textAlign: 'center' },
  num: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    height: 40,
    outlineStyle: 'none' as never,
    textAlign: 'center',
    color: colors.cream,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    backgroundColor: colors.bgRaised,
    borderRadius: radius.sm,
  },
  check: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte },
  smallBtn: { paddingVertical: space(2), paddingHorizontal: space(1) },
  smallBtnText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte },
  notes: {
    marginTop: space(5),
    minHeight: 80,
    color: colors.cream,
    fontFamily: fonts.body,
    fontSize: 15,
    padding: space(4),
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    textAlignVertical: 'top',
    outlineStyle: 'none' as never,
  },
  mood: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
