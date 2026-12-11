import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { generateSplit } from '@/src/coach';
import { CoachGate } from '@/src/components/CoachGate';
import { Body, Button, Card, Chip, Eyebrow, Field, H2, Icon, Row, Screen } from '@/src/components/ui';
import { makeSplitFromStarter, STARTER_SPLITS, type StarterSplit } from '@/src/splits';
import { copySharedSplit, lookupSharedSplit, normalizeCode, type SharedSplit } from '@/src/splitShare';
import { GOAL_LABEL, type Profile, uid, useStore } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';
import type { Split } from '@/src/training';

type Mode = 'pick' | 'ai' | 'own' | 'code';

export default function NewSplit() {
  const profile = useStore((s) => s.profile);
  const defaultDays = profile.daysPerWeek;
  const saveSplit = useStore((s) => s.saveSplit);
  const setActive = useStore((s) => s.setActiveSplit);
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'code' ? 'code' : 'pick');
  const [days, setDays] = useState(Math.min(6, Math.max(2, defaultDays || 4)));
  const [request, setRequest] = useState('');
  const [draft, setDraft] = useState<Split | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [seeAll, setSeeAll] = useState(false);
  const [openStarter, setOpenStarter] = useState<string | null>(null);
  const [autoRun, setAutoRun] = useState(false);

  const keep = (sp: Split, makeActive: boolean) => {
    saveSplit(sp);
    if (makeActive) setActive(sp.id);
    router.replace({ pathname: '/split/[id]', params: { id: sp.id } });
  };

  const generate = async () => {
    setBusy(true);
    setErr(null);
    setDraft(null);
    try {
      setDraft(await generateSplit(days, request.trim() || undefined));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'pick') {
    const picks = pickSplits(STARTER_SPLITS, profile);
    const shown = seeAll ? picks : picks.slice(0, 2);
    const setup = [
      profile.goals.map((g) => GOAL_LABEL[g].toLowerCase()).join(', '),
      profile.experience,
      `${days} days`,
      profile.equipment.trim().toLowerCase(),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <Screen padTop={false} contentStyle={{ gap: space(3) }}>
        <Card tone="bone" style={{ gap: space(3) }}>
          <Row gap={2}>
            <Icon name="sparkles" size={16} color={colors.brass} />
            <Text style={styles.boneTitle}>Let your coach build it</Text>
          </Row>
          <Text style={styles.boneText}>{`Based on your set-up: ${setup}`}</Text>
          <Row gap={2}>
            {[2, 3, 4, 5, 6].map((d) => (
              <Pressable
                key={d}
                onPress={() => setDays(d)}
                accessibilityRole="button"
                accessibilityLabel={`${d} days a week`}
                accessibilityState={{ selected: days === d }}
                style={[styles.dayChip, days === d && { backgroundColor: colors.onBone, borderColor: colors.onBone }]}
              >
                <Text style={[styles.dayText, days === d && { color: colors.cream }]}>{d}</Text>
              </Pressable>
            ))}
          </Row>
          <Button
            title="Build my split"
            onPress={() => {
              setAutoRun(true);
              setMode('ai');
            }}
          />
        </Card>

        <Row style={{ justifyContent: 'space-between', marginTop: space(4) }}>
          <H2>Picked for you</H2>
          {picks.length > 2 ? (
            <Pressable onPress={() => setSeeAll((v) => !v)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>{seeAll ? 'Show fewer' : 'See all'}</Text>
            </Pressable>
          ) : null}
        </Row>
        <Card style={{ padding: 0 }}>
          {shown.map(({ split: st, reason }, i) => {
            const isOpen = openStarter === st.name;
            return (
              <View key={st.name} style={[styles.row, i > 0 && styles.rowLine]}>
                <Pressable onPress={() => setOpenStarter(isOpen ? null : st.name)} accessibilityRole="button" accessibilityLabel={st.name}>
                  <Row>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{st.name}</Text>
                      <Text style={styles.rowMeta}>{st.workouts.map((w) => w.title).join(' · ')}</Text>
                      <Text style={styles.reason}>{reason}</Text>
                    </View>
                    <Icon name={isOpen ? 'chevron-down' : 'chevron-forward'} size={16} color={colors.textMuted} />
                  </Row>
                </Pressable>
                {isOpen ? (
                  <View style={{ gap: space(2), marginTop: space(2) }}>
                    <Body muted style={{ fontSize: 13 }}>
                      {st.blurb}
                    </Body>
                    <Button small title="Use this split" onPress={() => keep(makeSplitFromStarter(st), true)} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
        <Row gap={3} style={{ marginTop: space(2) }}>
          <SmallOption title="Friend’s code" text="Copy their split" onPress={() => setMode('code')} />
          <SmallOption title="Build your own" text="From scratch" onPress={() => setMode('own')} />
        </Row>
      </Screen>
    );
  }

  if (mode === 'code') return <FromCode onKeep={keep} />;

  if (mode === 'own') {
    return (
      <Screen padTop={false} contentStyle={{ gap: space(5) }}>
        <Field label="Split name" value={name} onChangeText={setName} placeholder="e.g. My 5-day split" autoFocus />
        <Body muted style={{ fontSize: 13 }}>
          Next you’ll add each workout and its exercises.
        </Body>
        <Button
          title="Create split"
          disabled={!name.trim()}
          onPress={() => {
            const t = new Date().toISOString();
            keep({ id: uid(), name: name.trim(), source: 'custom', workouts: [], createdAt: t, updatedAt: t }, false);
          }}
        />
      </Screen>
    );
  }

  // AI — only once the coach can actually be used, so nobody types out a request for nothing
  return (
    <Screen padTop={false} contentStyle={{ gap: space(5), paddingBottom: space(16) }}>
      <CoachGate
        alternatives={
          <>
            <Body muted style={{ fontSize: 13 }}>
              Or skip the coach:
            </Body>
            <Button small variant="secondary" title="Pick a ready-made split" onPress={() => setMode('pick')} />
            <Button small variant="ghost" title="Build your own" onPress={() => setMode('own')} />
          </>
        }
      >
        {autoRun ? (
          <AutoRun
            run={() => {
              setAutoRun(false);
              void generate();
            }}
          />
        ) : null}
        <View style={{ gap: space(2) }}>
          <Text style={label}>Workouts per week</Text>
          <Row gap={2}>
            {[2, 3, 4, 5, 6].map((d) => (
              <Chip key={d} label={String(d)} active={days === d} onPress={() => setDays(d)} />
            ))}
          </Row>
        </View>
        <Field
          label="Anything specific? (optional)"
          value={request}
          onChangeText={(t) => setRequest(t.slice(0, 500))}
          placeholder="e.g. 45 minutes max, one Pilates day, no barbell squats"
          multiline
        />
        <Button
          title={draft ? 'Try again' : 'Build my split'}
          icon="sparkles"
          loading={busy}
          onPress={generate}
          variant={draft ? 'secondary' : 'primary'}
        />
        {busy ? (
          <Row gap={2}>
            <ActivityIndicator color={colors.latte} />
            <Body muted style={{ fontSize: 13 }}>
              Designing your split — this can take up to a minute.
            </Body>
          </Row>
        ) : null}
        {err ? <Body style={{ color: colors.sand, fontSize: 14 }}>{err}</Body> : null}
        {draft ? (
          <View style={{ gap: space(3) }}>
            <H2>{draft.name}</H2>
            {draft.notes ? (
              <Body muted style={{ fontSize: 14 }}>
                {draft.notes}
              </Body>
            ) : null}
            {draft.workouts.map((w, i) => (
              <Card key={w.id} style={{ padding: space(4) }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.cream }}>
                  {i + 1}. {w.title}
                </Text>
                {w.focus ? (
                  <Body muted style={{ fontSize: 13 }}>
                    {w.focus}
                  </Body>
                ) : null}
                {w.exercises.map((e, k) => (
                  <Text key={k} style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 }}>
                    {e.name}{' '}
                    <Text style={{ color: colors.textFaint }}>
                      {e.sets} × {e.reps}
                    </Text>
                  </Text>
                ))}
              </Card>
            ))}
            <Button title="Save & make active" icon="checkmark" onPress={() => keep(draft, true)} />
            <Button title="Save without activating" variant="ghost" small onPress={() => keep(draft, false)} />
          </View>
        ) : null}
      </CoachGate>
    </Screen>
  );
}

function SmallOption({ title, text, onPress }: { title: string; text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={styles.small}>
      <Text style={styles.rowTitle}>{title}</Text>
      <Text style={styles.rowMeta}>{text}</Text>
    </Pressable>
  );
}

/** Ready-made splits ranked for this person: goals first, then how close the days are to theirs. */
function pickSplits(splits: StarterSplit[], profile: Profile) {
  return splits
    .map((st) => {
      const goals = st.goals.filter((g) => profile.goals.includes(g));
      const dayGap = Math.abs(st.days - (profile.daysPerWeek || 4));
      const reason = goals.length
        ? `Fits your ${GOAL_LABEL[goals[0]].toLowerCase()} goal`
        : dayGap === 0
          ? `Matches your ${st.days} days a week`
          : `${st.days} days a week`;
      return { split: st, reason, score: goals.length * 3 - dayGap };
    })
    .sort((a, b) => b.score - a.score);
}

const styles = StyleSheet.create({
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.onBone },
  boneText: { fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted },
  dayChip: {
    flex: 1,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(43,33,28,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.onBone },
  link: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textMuted },
  row: { paddingHorizontal: space(4), paddingVertical: space(3.5) },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.cream },
  rowMeta: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  reason: { fontFamily: fonts.body, fontSize: 13, color: colors.latte, marginTop: 2 },
  small: {
    flex: 1,
    padding: space(4),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
});

/** Runs once when it mounts — used to build the split as soon as the coach is allowed. */
function AutoRun({ run }: { run: () => void }) {
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    run();
  }, [run]);
  return null;
}

const label = { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 } as const;

/** Copy a friend's split by its 6-character code. */
function FromCode({ onKeep }: { onKeep: (sp: Split, makeActive: boolean) => void }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<{ split: SharedSplit; sharedBy: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const look = async () => {
    setBusy(true);
    setErr(null);
    setFound(null);
    try {
      const r = await lookupSharedSplit(code);
      if (!r) setErr('No split with that code — check it with your friend. Codes are 6 letters and numbers.');
      else setFound(r);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen padTop={false} contentStyle={{ gap: space(5), paddingBottom: space(16) }}>
      <Body muted>
        Ask your friend for the code on their split’s page (Share with friends). You get their workouts, exercises and number of sets — your
        own weights fill in as you train.
      </Body>
      <Field
        label="Split code"
        value={code}
        onChangeText={(t) => {
          setCode(normalizeCode(t));
          setFound(null);
        }}
        placeholder="e.g. K7P2QD"
        autoCapitalize="characters"
        autoCorrect={false}
        voice={false}
        autoFocus
      />
      <Button title="Find split" icon="search" loading={busy} disabled={code.length !== 6} onPress={look} />
      {err ? <Body style={{ color: colors.sand, fontSize: 14 }}>{err}</Body> : null}
      {found ? (
        <View style={{ gap: space(3) }}>
          <Eyebrow>From @{found.sharedBy}</Eyebrow>
          <H2>{found.split.name}</H2>
          {found.split.workouts.map((w, i) => (
            <Card key={i} style={{ padding: space(4) }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.cream }}>
                {i + 1}. {w.title}
              </Text>
              {w.focus ? (
                <Body muted style={{ fontSize: 13 }}>
                  {w.focus}
                </Body>
              ) : null}
              {w.exercises.map((e, k) => (
                <Text key={k} style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, marginTop: 2 }}>
                  {e.name}
                  {e.sets ? <Text style={{ color: colors.textFaint }}>{`  ${e.sets} set${e.sets === 1 ? '' : 's'}`}</Text> : null}
                </Text>
              ))}
            </Card>
          ))}
          <Button title="Save & make active" icon="checkmark" onPress={() => onKeep(copySharedSplit(found.split, found.sharedBy), true)} />
          <Button
            title="Save without activating"
            variant="ghost"
            small
            onPress={() => onKeep(copySharedSplit(found.split, found.sharedBy), false)}
          />
        </View>
      ) : null}
    </Screen>
  );
}
