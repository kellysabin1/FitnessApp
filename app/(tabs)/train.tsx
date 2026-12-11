import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, tap, Display, Empty, Eyebrow, H2, Icon, Italic, Row, Screen, SectionHeader } from '@/src/components/ui';
import { finished, personalRecords, relativeDay, whenLabel, setsDone, workoutDurationMin, workoutVolumeKg } from '@/src/stats';
import { useStore, Workout } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { addExercisesByName } from '@/src/workoutActions';
import { TEMPLATES } from '@/src/templates';
import { pickStarters } from '@/src/starters';
import { socialEnabled } from '@/src/config';
import { TodayTasks } from '@/src/social/TodayTasks';
import { UpNextCard } from '@/src/components/UpNext';
import { displayWeight, weightLabel } from '@/src/units';
import { VoiceLog } from '@/src/components/VoiceLog';
import { TopBar } from '@/src/components/ProfileAvatar';

export default function Train() {
  const s = useStore();
  const done = finished(s.workouts);
  const prs = personalRecords(s.workouts).slice(0, 6);
  const wl = weightLabel(s.units);
  const starters = pickStarters(TEMPLATES, s.profile, s.workouts);
  const [showAll, setShowAll] = useState(false);

  const startFromTemplate = (t: (typeof TEMPLATES)[number]) => {
    const id = s.startWorkout(t.title);
    addExercisesByName(id, t.exercises);
    router.push(`/workout/${id}`);
  };

  return (
    <Screen>
      <TopBar>
        <Eyebrow>Train</Eyebrow>
      </TopBar>
      <Display style={{ marginTop: space(2) }}>
        Lift, flow, <Italic>repeat.</Italic>
      </Display>

      <UpNextCard style={{ marginTop: space(6) }} />
      <View style={{ marginTop: space(3) }}>
        <VoiceLog />
      </View>

      <Text style={styles.eyebrowSmall}>Create</Text>
      <Row gap={2} style={{ marginTop: space(3), alignItems: 'stretch' }}>
        <CreateTile
          title="Workout"
          sub="one session"
          label="Start empty workout"
          onPress={() => router.push(`/workout/${s.startWorkout()}`)}
        />
        <CreateTile title="Split" sub="a weekly plan" label="New split" onPress={() => router.push('/split-new')} />
        {socialEnabled() ? (
          <CreateTile title="Challenge" sub="solo or friends" label="New challenge" onPress={() => router.push('/challenge-new')} />
        ) : null}
      </Row>
      <Button
        title="Log a past workout"
        icon="time-outline"
        variant="ghost"
        small
        style={{ marginTop: space(2) }}
        onPress={() => router.push('/log-past')}
      />

      <TodayTasks />

      <SectionHeader title="Your splits" action="+ New split" onAction={() => router.push('/split-new')} />
      {s.splits.length === 0 ? (
        <Empty
          icon="folder-open-outline"
          title="No splits yet"
          text="A split is a folder of workouts you rotate through. Build your own, let your coach design one, or start from a ready-made split."
        >
          <Button title="Create a split" icon="add" onPress={() => router.push('/split-new')} />
          <Button
            title="Have a friend’s code?"
            variant="ghost"
            small
            style={{ marginTop: space(2) }}
            onPress={() => router.push({ pathname: '/split-new', params: { mode: 'code' } })}
          />
        </Empty>
      ) : (
        <View style={{ gap: space(3) }}>
          {s.splits.map((sp) => (
            <Card key={sp.id} onPress={() => router.push({ pathname: '/split/[id]', params: { id: sp.id } })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row gap={2} style={{ flex: 1 }}>
                  <Icon
                    name={sp.id === s.activeSplitId ? 'folder-open' : 'folder-outline'}
                    size={18}
                    color={sp.id === s.activeSplitId ? colors.latte : colors.textMuted}
                  />
                  <H2 style={{ fontSize: 20, flex: 1 }}>{sp.name}</H2>
                </Row>
                {sp.id === s.activeSplitId ? (
                  <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.latte, letterSpacing: 1 }}>ACTIVE</Text>
                ) : null}
              </Row>
              <Body muted numberOfLines={1} style={{ fontSize: 13, marginTop: space(1) }}>
                {sp.workouts.length} workout{sp.workouts.length === 1 ? '' : 's'} · {sp.workouts.map((w) => w.title).join(' · ')}
              </Body>
            </Card>
          ))}
        </View>
      )}

      <SectionHeader title="Picked for you" action="Edit" onAction={() => router.push('/you')} />
      <View style={{ gap: space(3) }}>
        {(showAll ? starters : starters.slice(0, 3)).map(({ template: t, reason, minutes }) => (
          <Card key={t.title} onPress={() => startFromTemplate(t)} accessibilityLabel={`Start ${t.title}`}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <H2 style={{ fontSize: 21, flex: 1 }}>{t.title}</H2>
              <Text style={styles.minutes}>{minutes} min</Text>
            </Row>
            <Text style={styles.reason}>{reason}</Text>
            <Body muted numberOfLines={1} style={{ fontSize: 13, marginTop: space(1) }}>
              {t.exercises.join(' · ')}
            </Body>
          </Card>
        ))}
        {starters.length > 3 ? (
          <Button
            title={showAll ? 'Show fewer' : `See all ${starters.length}`}
            variant="ghost"
            small
            onPress={() => setShowAll((v) => !v)}
          />
        ) : null}
      </View>

      {prs.length ? (
        <>
          <SectionHeader title="Personal records" />
          <Card>
            {prs.map((pr, i) => (
              <Row
                key={pr.name}
                style={{
                  justifyContent: 'space-between',
                  paddingVertical: space(2.5),
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: colors.line,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.bodyMedium, color: colors.cream, fontSize: 15 }}>{pr.name}</Text>
                  <Text style={{ fontFamily: fonts.body, color: colors.textFaint, fontSize: 12 }}>
                    {displayWeight(pr.weightKg, s.units)} {wl} × {pr.reps} · {relativeDay(pr.date)}
                  </Text>
                </View>
                <Text style={{ fontFamily: fonts.display, color: colors.brass, fontSize: 22 }}>
                  {displayWeight(pr.e1rm, s.units, 0)}
                  <Text style={{ fontSize: 12, fontFamily: fonts.body, color: colors.textMuted }}> {wl} 1RM</Text>
                </Text>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="History" />
      {done.length === 0 ? (
        <Empty
          icon="barbell-outline"
          title="No workouts yet"
          text="Your finished sessions will live here, with volume, duration and PRs."
        />
      ) : (
        <View style={{ gap: space(3) }}>
          {done.map((w) => (
            <HistoryCard key={w.id} w={w} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function HistoryCard({ w }: { w: Workout }) {
  const units = useStore((s) => s.units);
  const vol = workoutVolumeKg(w);
  return (
    <Card onPress={() => router.push(`/workout/${w.id}`)}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Eyebrow color={colors.textMuted}>{whenLabel(w.startedAt)}</Eyebrow>
        {w.mood ? <Text style={{ color: colors.latte }}>{'✦'.repeat(w.mood)}</Text> : null}
      </Row>
      <H2 style={{ marginTop: space(1) }}>{w.title}</H2>
      <Body muted style={{ fontSize: 13 }}>
        {workoutDurationMin(w)} min · {w.exercises.length} exercises · {setsDone(w)} sets
        {vol ? ` · ${displayWeight(vol, units, 0)} ${weightLabel(units)} volume` : ''}
      </Body>
    </Card>
  );
}

function CreateTile({ title, sub, label, onPress }: { title: string; sub: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}
    >
      <Text style={{ fontFamily: fonts.body, fontSize: 20, color: colors.cream, lineHeight: 22 }}>+</Text>
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream, marginTop: space(1) }}>{title}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 11.5, color: colors.textFaint, marginTop: 2 }}>{sub}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  eyebrowSmall: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: colors.textMuted,
    marginTop: space(6),
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space(3),
    paddingHorizontal: space(2),
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  minutes: { fontFamily: fonts.body, fontSize: 12.5, color: colors.textMuted, marginTop: 6 },
  reason: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: colors.latte, marginTop: 2 },
});
