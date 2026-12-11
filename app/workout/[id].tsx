import { type NativeStackNavigationProp, router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, Eyebrow, Icon, Row, Screen, tap } from '@/src/components/ui';
import { Rest, RestTimer } from '@/src/components/RestTimer';
import { gainVsLast, mmss, plateMath, REST_CHOICES, restFor, usesBarbell } from '@/src/workoutMath';
import { prEvents } from '@/src/analytics';
import { socialEnabled } from '@/src/config';
import { CATEGORY_LABEL } from '@/src/exercises';
import { When, WhenPicker } from '@/src/components/WhenPicker';
import { beats, isWorkingSet, nextSetKind, previousSession, setsDone, whenLabel, workoutDurationMin } from '@/src/stats';
import { displayWeight, inputToKg, kgToInput, Units, weightLabel } from '@/src/units';
import { afterWorkoutSaved } from '@/src/social/after';
import { myChallenges, removeWorkoutPosts } from '@/src/social/api';
import { SetEntry, todayKey, uid, useStore, WorkoutExercise } from '@/src/store';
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [rest, setRest] = useState<Rest | null>(null);
  const restTimer = useStore((s) => s.restTimer) ?? { on: true, sec: 120 };
  const setStore = useStore((s) => s.set);
  const endRest = useCallback(() => setRest(null), []);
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
          ? 'A workout needs at least one completed set — tick one off, or delete it from the ••• menu.'
          : 'Tick off at least one set to finish — or delete this workout from the ••• menu.'}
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
            <Row gap={3}>
              {!isDone && !finishing ? (
                <Pressable
                  onPress={() => {
                    if (!hasSet) return;
                    setRest(null);
                    setFinishing(true);
                  }}
                  disabled={!hasSet}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Finish"
                  style={[styles.headerFinish, !hasSet && { opacity: 0.45 }]}
                >
                  <Text style={styles.headerFinishText}>Finish</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setMenuOpen((v) => !v)} hitSlop={12} accessibilityRole="button" accessibilityLabel="More options">
                <Icon name="ellipsis-horizontal" color={colors.textMuted} />
              </Pressable>
            </Row>
          ),
        }}
      />
      <Screen padTop={false}>
        {menuOpen ? (
          <Card style={{ marginBottom: space(3), padding: space(2) }}>
            <Pressable
              onPress={() => {
                setMenuOpen(false);
                confirmDelete();
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete workout"
              style={styles.menuRow}
            >
              <Icon name="trash-outline" size={18} color={colors.danger} />
              <Text style={[styles.menuText, { color: colors.danger }]}>Delete workout</Text>
            </Pressable>
          </Card>
        ) : null}
        {finishing && hasSet ? (
          <>
            <FinishSummary
              workoutId={w.id}
              mood={mood}
              setMood={setMood}
              onSave={(share) => {
                saved.current = true;
                update(w.id, (cur) => ({ ...cur, shareWithFriends: share }));
                finishWorkout(w.id, mood);
                afterWorkoutSaved(w.id, { announce: true });
                router.back();
              }}
            />
            <Button title="Back to workout" variant="ghost" style={{ marginTop: space(2) }} onPress={() => setFinishing(false)} />
          </>
        ) : (
          <>
            {rest ? (
              <View style={{ marginBottom: space(3) }}>
                <RestTimer
                  rest={rest}
                  onChange={setRest}
                  onDone={endRest}
                  onTurnOff={() => {
                    setRest(null);
                    setStore({ restTimer: { ...restTimer, on: false } });
                    // exercise-level settings would keep it on, so clear them for this workout
                    update(w.id, (cur) => ({ ...cur, exercises: cur.exercises.map((e) => ({ ...e, restSec: undefined })) }));
                  }}
                />
              </View>
            ) : null}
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
                  restSec={isDone ? undefined : restFor(ex, restTimer)}
                  onRestChange={(sec) => setEx(ex.id, (e) => ({ ...e, restSec: sec }))}
                  onSetDone={(i) => {
                    const sec = restFor(ex, restTimer);
                    if (isDone || !sec) return;
                    const nextSet = ex.sets.findIndex((x, j) => j > i && !x.done);
                    const nextEx = nextSet < 0 ? w.exercises.slice(idx + 1).find((e) => e.sets.some((x) => !x.done)) : undefined;
                    const target = nextSet >= 0 ? ex.sets[nextSet] : nextEx?.sets.find((x) => !x.done);
                    const what = target?.weightKg && target.reps ? ` · ${displayWeight(target.weightKg, units)} × ${target.reps}` : '';
                    const next = nextSet >= 0 ? `${ex.name} set ${nextSet + 1}${what}` : nextEx ? `${nextEx.name}${what}` : undefined;
                    setRest({ endsAt: Date.now() + sec * 1000, total: sec, exName: ex.name, next });
                  }}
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
                variant="accent"
                icon="checkmark"
                style={{ marginTop: space(6) }}
                disabled={!hasSet}
                onPress={() => {
                  setRest(null);
                  setFinishing(true);
                }}
              />
            )}
            {!hasSet ? needSet : null}
          </>
        )}
      </Screen>
    </>
  );
}

const MOODS = ['Rough', 'Meh', 'Solid', 'Strong', 'Best'];

/** End-of-workout summary: bone stats + new bests, a worded mood, opt-in sharing and which challenge it counts toward. */
function FinishSummary({
  workoutId,
  mood,
  setMood,
  onSave,
}: {
  workoutId: string;
  mood: number;
  setMood: (m: number) => void;
  onSave: (shareWithFriends: boolean) => void;
}) {
  const all = useStore((s) => s.workouts);
  const units = useStore((s) => s.units);
  const signedIn = useStore((s) => !!s.account?.username);
  const [share, setShare] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const [challenge, setChallenge] = useState<string>();
  useEffect(() => {
    if (!signedIn || !socialEnabled()) return;
    const day = todayKey();
    myChallenges()
      .then((cs) => setChallenge(cs.find((c) => c.starts_on <= day && day <= c.ends_on)?.name))
      .catch(() => {});
  }, [signedIn]);

  const w = all.find((x) => x.id === workoutId);
  if (!w) return null;
  const done = { ...w, finishedAt: new Date(openedAt).toISOString() };
  const others = all.filter((x) => x.id !== w.id);
  const before = prEvents(others);
  const bests = prEvents([...others, done]).filter(
    (e) =>
      w.exercises.some((x) => x.name === e.name) && !before.some((b) => b.name === e.name && b.date === e.date && b.e1rmKg === e.e1rmKg),
  );
  const sets = setsDone(w);
  const volumeKg = w.exercises.reduce(
    (t, e) => t + e.sets.reduce((u, x) => (x.done && !x.warmup && x.weightKg && x.reps ? u + x.weightKg * x.reps : u), 0),
    0,
  );
  const minutes = Math.max(1, Math.round((openedAt - +new Date(w.startedAt)) / 60000));
  const stats: [string, string][] = [
    [`${minutes}`, 'min'],
    [`${sets}`, sets === 1 ? 'set' : 'sets'],
    ...(volumeKg
      ? ([[Number(displayWeight(volumeKg, units, 0)).toLocaleString(), `${weightLabel(units)} lifted`]] as [string, string][])
      : []),
  ];

  return (
    <View style={{ gap: space(3) }}>
      <Card tone="bone" style={{ gap: space(3) }}>
        <Text style={[styles.cardTitle, { color: colors.onBone }]}>Workout done</Text>
        <Row style={{ justifyContent: 'space-between' }}>
          {stats.map(([v, l]) => (
            <View key={l}>
              <Text style={styles.sumValue}>{v}</Text>
              <Text style={styles.sumLabel}>{l}</Text>
            </View>
          ))}
        </Row>
        {bests.length ? (
          <View style={{ gap: space(1.5) }}>
            {bests.map((b) => (
              <Row key={b.name} gap={2}>
                <View style={styles.prBadge}>
                  <Text style={styles.prBadgeText}>NEW BEST</Text>
                </View>
                <Text style={styles.prText}>{`${b.name} · ${displayWeight(b.weightKg, units)} × ${b.reps}`}</Text>
              </Row>
            ))}
          </View>
        ) : null}
      </Card>
      <Card style={{ gap: space(3) }}>
        <Text style={styles.cardTitle}>How did that feel?</Text>
        <Row gap={2} style={{ justifyContent: 'space-between' }}>
          {MOODS.map((label, k) => {
            const m = k + 1;
            return (
              <Pressable
                key={m}
                onPress={() => {
                  tap();
                  setMood(m);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: mood === m }}
                style={[styles.mood, mood === m && { backgroundColor: colors.latte, borderColor: colors.latte }]}
              >
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: mood === m ? colors.onBone : colors.cream }}>{label}</Text>
              </Pressable>
            );
          })}
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.shareText}>Share with friends</Text>
          <Switch
            value={share}
            onValueChange={setShare}
            trackColor={{ true: colors.burgundy, false: colors.cardSoft }}
            thumbColor={colors.cream}
            accessibilityLabel="Share with friends"
          />
        </Row>
        {challenge ? <Body muted style={{ fontSize: 13 }}>{`Counts toward ${challenge}`}</Body> : null}
        <Button title="Save workout" variant="accent" onPress={() => onSave(share)} />
      </Card>
    </View>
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
  restSec,
  onRestChange,
  onSetDone,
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
  /** rest after each set (0 = off); undefined hides the chip (finished workouts) */
  restSec?: number;
  onRestChange: (sec: number) => void;
  onSetDone: (setIndex: number) => void;
  onChange: (fn: (e: WorkoutExercise) => WorkoutExercise) => void;
  onRemove: () => void;
}) {
  const cols = columnsFor(ex.kind, units, ex.category === 'cardio');
  const setSet = (i: number, patch: Partial<SetEntry>) =>
    onChange((e) => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const [restOpen, setRestOpen] = useState(false);
  const showLast = !!previous && (ex.kind === 'weighted' || ex.kind === 'bodyweight');
  const lastFor = (k: number) => {
    const p = previous?.sets[k - 1];
    if (!p) return '—';
    return ex.kind === 'weighted' && p.weightKg ? `${displayWeight(p.weightKg, units)}×${p.reps ?? '?'}` : `${p.reps ?? '?'}`;
  };
  const gain = gainVsLast(ex, previous?.sets, units);
  // plate math for the set you're on (first one not ticked off, else the last)
  const current = ex.sets.find((x) => !x.done && !x.warmup) ?? ex.sets[ex.sets.length - 1];
  const plates = ex.kind === 'weighted' && usesBarbell(ex.name) ? plateMath(current?.weightKg, units) : undefined;

  return (
    <Card style={[{ padding: space(4) }, superset ? { borderLeftWidth: 3, borderLeftColor: colors.latte } : null]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          {superset ? <Text style={styles.superset}>{`Superset ${superset}`}</Text> : null}
          <Text style={styles.cardTitle}>{ex.name}</Text>
          <Text style={styles.meta}>{CATEGORY_LABEL[ex.category]}</Text>
          {showLast ? (
            <Text style={styles.last} numberOfLines={1}>
              Last time · {new Date(previous!.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </Text>
          ) : null}
          {gain ? (
            <View style={styles.gain}>
              <Text style={styles.gainText}>{`▲ +${gain} ${weightLabel(units)} vs last time`}</Text>
            </View>
          ) : null}
        </View>
        <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove exercise">
          <Icon name="close" size={18} color={colors.textFaint} />
        </Pressable>
      </Row>

      <Row gap={2} style={{ marginTop: space(3), paddingHorizontal: space(1) }}>
        <Text style={[styles.colHead, { width: 28 }]}>SET</Text>
        {showLast ? <Text style={[styles.colHead, { width: 56 }]}>LAST</Text> : null}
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
          style={[styles.setRow, set.done && { backgroundColor: set.warmup ? 'rgba(169,155,136,0.12)' : 'rgba(232,224,210,0.13)' }]}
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
          {showLast ? (
            <Text style={styles.lastCell} numberOfLines={1}>
              {set.warmup ? '—' : lastFor(ex.sets.slice(0, i + 1).filter(isWorkingSet).length)}
            </Text>
          ) : null}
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
              if (!set.done && !autoDone) onSetDone(i);
            }}
            accessibilityLabel={set.done ? 'Set done. Tap to undo' : 'Mark set done'}
            style={[styles.check, set.done && { backgroundColor: colors.latte, borderColor: colors.latte }]}
          >
            <Icon name="checkmark" size={16} color={set.done ? colors.onBone : colors.textFaint} />
          </Pressable>
        </Row>
      ))}

      {plates ? <Text style={styles.plates}>{plates}</Text> : null}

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
      {restSec != null && ex.kind !== 'timed' && ex.kind !== 'distance' ? (
        <View style={{ marginTop: space(1) }}>
          <Pressable
            onPress={() => setRestOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={restSec ? `Rest ${mmss(restSec)}, on. Change` : 'Rest timer off. Change'}
            style={styles.restChip}
          >
            <Text style={styles.restChipText}>{restSec ? `⏱ Rest ${mmss(restSec)} · On` : '⏱ Rest · Off'}</Text>
          </Pressable>
          {restOpen ? (
            <Row gap={2} style={{ marginTop: space(2), flexWrap: 'wrap' }}>
              {REST_CHOICES.map((sec) => (
                <Pressable
                  key={sec}
                  onPress={() => {
                    tap();
                    onRestChange(sec);
                    setRestOpen(false);
                  }}
                  accessibilityState={{ selected: sec === restSec }}
                  style={[styles.restOpt, sec === restSec && { backgroundColor: colors.latte, borderColor: colors.latte }]}
                >
                  <Text style={[styles.restOptText, sec === restSec && { color: colors.onBone }]}>{sec ? mmss(sec) : 'Off'}</Text>
                </Pressable>
              ))}
            </Row>
          ) : null}
        </View>
      ) : null}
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
  headerFinish: { backgroundColor: colors.burgundy, borderRadius: radius.pill, paddingHorizontal: space(4), paddingVertical: space(1.5) },
  headerFinishText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), padding: space(2) },
  menuText: { fontFamily: fonts.bodyMedium, fontSize: 15 },
  lastCell: { width: 56, textAlign: 'center', fontFamily: fonts.body, fontSize: 13, color: colors.textFaint },
  gain: {
    alignSelf: 'flex-start',
    marginTop: space(1.5),
    backgroundColor: colors.burgundy,
    borderRadius: radius.pill,
    paddingHorizontal: space(2.5),
    paddingVertical: 3,
  },
  gainText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.cream, letterSpacing: 0.3 },
  plates: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginTop: space(2), paddingHorizontal: space(1) },
  restChip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cardSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
  },
  restChipText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted },
  restOpt: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
  },
  restOptText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.cream },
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
  sumValue: { fontFamily: fonts.display, fontSize: 28, color: colors.onBone },
  sumLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.onBoneMuted },
  prBadge: { backgroundColor: colors.burgundy, borderRadius: radius.pill, paddingHorizontal: space(2), paddingVertical: 2 },
  prBadgeText: { fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 1, color: colors.cream },
  prText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.onBone },
  shareText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream },
  mood: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
