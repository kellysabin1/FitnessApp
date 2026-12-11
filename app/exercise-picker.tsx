import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Field, Icon, Row, tap } from '@/src/components/ui';
import { lastPerformance } from '@/src/stats';
import { displayWeight } from '@/src/units';
import { usesBarbell } from '@/src/workoutMath';
import { allExercises, CATEGORY_LABEL, type ExerciseCategory, type ExerciseDef, type ExerciseKind } from '@/src/exercises';
import { useStore } from '@/src/store';
import { colors, fonts, gradients, radius, space } from '@/src/theme';
import { addExercisesByName } from '@/src/workoutActions';

const KIND_LABEL: Record<ExerciseKind, string> = {
  weighted: 'Weight × reps',
  bodyweight: 'Reps only',
  timed: 'Time',
  distance: 'Distance',
};

/** Muscle filters (a chip can cover several muscle names), then the non-lifting categories. */
const MUSCLES: Record<string, string[]> = {
  Glutes: ['Glutes', 'Hips'],
  Hamstrings: ['Hamstrings'],
  Legs: ['Legs', 'Quads', 'Calves'],
  Core: ['Core', 'Obliques'],
  Back: ['Back', 'Spine'],
  Chest: ['Chest'],
  Shoulders: ['Shoulders'],
  Arms: ['Biceps', 'Triceps'],
};
const OTHER: ExerciseCategory[] = ['pilates', 'mobility', 'cardio'];

type Filter = string; // 'all' | 'recent' | 'mine' | a MUSCLES key | a category

/** What it's done with, from the name: so you know what to load. */
function equipmentOf(e: ExerciseDef) {
  const n = e.name.toLowerCase();
  if (e.custom) return 'your exercise';
  if (e.category !== 'strength') return CATEGORY_LABEL[e.category].toLowerCase();
  if (usesBarbell(e.name) || /barbell|deadlift|good morning/.test(n)) return 'barbell';
  if (/dumbbell|goblet|arnold|lateral raise|hammer|bicep curl|farmer|bulgarian|rear delt/.test(n)) return 'dumbbell';
  if (/cable|pushdown|face pull|pallof|rope/.test(n)) return 'cable';
  if (/machine|leg press|hack|extension|leg curl|pulldown|assisted|landmine/.test(n)) return 'machine';
  return e.kind === 'weighted' ? 'weights' : 'bodyweight';
}

export default function ExercisePicker() {
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>();
  const workouts = useStore((s) => s.workouts);
  const custom = useStore((s) => s.customExercises);
  const addCustom = useStore((s) => s.addCustomExercise);
  const [q, setQ] = useState('');
  const units = useStore((s) => s.units);
  const [cat, setCat] = useState<Filter | null>(null); // null = Recent if you have any, else All
  const [creating, setCreating] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const library = useMemo(() => allExercises(custom), [custom]);

  const recent = useMemo(() => {
    const names: string[] = [];
    for (const w of workouts) for (const e of w.exercises) if (!names.includes(e.name)) names.push(e.name);
    return names.slice(0, 20);
  }, [workouts]);

  const filter = cat ?? (recent.length ? 'recent' : 'all');
  const list = useMemo((): ExerciseDef[] => {
    const query = q.trim().toLowerCase();
    // searching looks through everything, whatever chip is on
    if (query) return library.filter((e) => e.name.toLowerCase().includes(query) || e.muscle.toLowerCase().includes(query));
    if (filter === 'recent')
      return recent.map(
        (n) => library.find((e) => e.name === n) ?? ({ name: n, category: 'strength', muscle: 'Custom', kind: 'weighted' } as ExerciseDef),
      );
    if (filter === 'mine') return library.filter((e) => e.custom);
    if (MUSCLES[filter]) return library.filter((e) => e.category === 'strength' && MUSCLES[filter].includes(e.muscle));
    return library.filter((e) => filter === 'all' || e.category === filter);
  }, [q, filter, recent, library]);

  const lastLabel = (name: string) => {
    const sets = lastPerformance(workouts, name);
    const top = sets?.filter((x) => !x.warmup).sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0))[0];
    if (!top) return undefined;
    if (top.weightKg && top.reps) return `Last ${displayWeight(top.weightKg, units)}×${top.reps}`;
    if (top.reps) return `Last ${top.reps} reps`;
    return undefined;
  };

  const newName = q.trim() && !library.some((e) => e.name.toLowerCase() === q.trim().toLowerCase()) ? q.trim() : null;
  const toggle = (n: string) => {
    tap();
    setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  };

  return (
    <LinearGradient colors={gradients.screen} style={{ flex: 1 }}>
      <View style={{ padding: space(5), paddingBottom: space(2), gap: space(3) }}>
        <Field value={q} onChangeText={setQ} placeholder="Search exercises or muscles" autoFocus />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
          {recent.length ? <Chip label="Recent" active={filter === 'recent'} onPress={() => setCat('recent')} /> : null}
          {Object.keys(MUSCLES).map((m) => (
            <Chip key={m} label={m} active={filter === m} onPress={() => setCat(m)} />
          ))}
          {OTHER.map((c) => (
            <Chip key={c} label={CATEGORY_LABEL[c]} active={filter === c} onPress={() => setCat(c)} />
          ))}
          {custom.length ? <Chip label="Yours" active={filter === 'mine'} onPress={() => setCat('mine')} /> : null}
          <Chip label="All" active={filter === 'all'} onPress={() => setCat('all')} />
        </ScrollView>
      </View>
      <FlatList
        data={list}
        keyExtractor={(e) => e.name}
        contentContainerStyle={{ paddingHorizontal: space(5), paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          newName || creating ? (
            <CreateExercise
              name={newName ?? ''}
              onCreate={(def) => {
                addCustom(def);
                setPicked((p) => [...p, def.name]);
                setQ('');
                setCreating(false);
              }}
            />
          ) : undefined
        }
        ListFooterComponent={
          !newName && !creating ? (
            <Row gap={1} style={{ justifyContent: 'center', marginTop: space(4) }}>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted }}>Can’t find it?</Text>
              <Pressable onPress={() => setCreating(true)} hitSlop={8} accessibilityRole="button">
                <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte, textDecorationLine: 'underline' }}>
                  Create your own exercise
                </Text>
              </Pressable>
            </Row>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Item
            name={item.name}
            sub={`${item.custom ? 'Yours' : item.muscle} · ${equipmentOf(item)}`}
            last={lastLabel(item.name)}
            selected={picked.includes(item.name)}
            onPress={() => toggle(item.name)}
          />
        )}
      />
      {picked.length ? (
        <View style={{ position: 'absolute', left: space(4), right: space(4), bottom: space(8) }}>
          <Card tone="bone" style={{ paddingVertical: space(3), paddingHorizontal: space(4) }}>
            <Row>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onBone }}>{`${picked.length} selected`}</Text>
                <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted }}>
                  {picked.join(', ')}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  tap();
                  if (workoutId) addExercisesByName(workoutId, picked);
                  router.back();
                }}
                accessibilityRole="button"
                accessibilityLabel={`Add ${picked.length} exercise${picked.length > 1 ? 's' : ''}`}
                style={{
                  backgroundColor: colors.burgundy,
                  borderRadius: radius.pill,
                  paddingHorizontal: space(6),
                  paddingVertical: space(3),
                }}
              >
                <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: colors.cream }}>Add</Text>
              </Pressable>
            </Row>
          </Card>
        </View>
      ) : null}
    </LinearGradient>
  );
}

/** "Can't find it?" — save a new exercise to your library. */
function CreateExercise({ name: typed, onCreate }: { name: string; onCreate: (d: ExerciseDef) => void }) {
  const [own, setOwn] = useState('');
  const name = typed || own.trim();
  const [kind, setKind] = useState<ExerciseKind>('weighted');
  const [category, setCategory] = useState<ExerciseCategory>('strength');
  return (
    <Card style={{ gap: space(3), marginBottom: space(3), borderColor: 'rgba(216,193,166,0.3)' }}>
      {typed ? (
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream }}>Create “{typed}”</Text>
      ) : (
        <Field label="Exercise name" value={own} onChangeText={setOwn} placeholder="e.g. Monster Walk" autoFocus />
      )}
      <Text style={label}>How do you log it?</Text>
      <Row gap={2} style={{ flexWrap: 'wrap' }}>
        {(Object.keys(KIND_LABEL) as ExerciseKind[]).map((k) => (
          <Chip key={k} label={KIND_LABEL[k]} active={kind === k} onPress={() => setKind(k)} />
        ))}
      </Row>
      <Text style={label}>Type</Text>
      <Row gap={2} style={{ flexWrap: 'wrap' }}>
        {(Object.keys(CATEGORY_LABEL) as ExerciseCategory[]).map((c) => (
          <Chip key={c} label={CATEGORY_LABEL[c]} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </Row>
      <Button
        small
        icon="add"
        title="Save to my exercises"
        disabled={!name}
        onPress={() => onCreate({ name, kind, category, muscle: CATEGORY_LABEL[category], custom: true })}
      />
    </Card>
  );
}

function Item({
  name,
  sub,
  last,
  selected,
  onPress,
}: {
  name: string;
  sub: string;
  last?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={{ paddingVertical: space(3.5), borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.cream }}>{name}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textFaint, marginTop: 2 }}>{sub}</Text>
        </View>
        {last ? <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textMuted, marginRight: space(3) }}>{last}</Text> : null}
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: 1,
            borderColor: selected ? colors.latte : colors.line,
            backgroundColor: selected ? colors.latte : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? <Icon name="checkmark" size={15} color={colors.onBone} /> : null}
        </View>
      </Row>
    </Pressable>
  );
}

const label = { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 } as const;
