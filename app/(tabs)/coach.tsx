import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Card, Display, Eyebrow, H2, Icon, Italic, Row, tap } from '@/src/components/ui';
import { askCoach, generatePlan } from '@/src/coach';
import { rememberThis } from '@/src/coachMemoryStore';
import { hasConsent } from '@/src/consent';
import { CoachConsentBody } from '@/src/components/CoachGate';
import { CoachDisclaimer } from '@/src/components/CoachSafety';
import { Dictate } from '@/src/components/VoiceButton';
import { appendDictation } from '@/src/voice';
import { type CoachPlan, useStore, type Workout } from '@/src/store';
import { daysLeftInWeek } from '@/src/stats';
import { plannedMinutes } from '@/src/starters';
import { exerciseLabel, saveToCoachFolder, startPlannedWorkout, toPlanned } from '@/src/splits';
import { checkCoachAccess, type CoachAccess, isCoachConfigured, usesAccountForCoach } from '@/src/api';
import { router, useFocusEffect } from 'expo-router';
import { colors, fonts, gradients, radius, space } from '@/src/theme';
import { TopBar } from '@/src/components/ProfileAvatar';

const PROMPTS = [
  { label: 'Am I progressing?', ask: 'Am I progressing on my lifts?' },
  { label: 'What should I train today?', ask: 'What should I train today based on my recovery?' },
  { label: 'Build me a split', ask: 'Build me a split for my goals' },
  { label: 'New exercises', ask: 'Suggest 3 new exercises to rotate in' },
  { label: 'Set a target', ask: 'Help me set a target for my goals' },
  { label: 'Raise my step goal?', ask: 'Should I raise my step goal?' },
];

export default function Coach() {
  const s = useStore();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPlan, setShowPlan] = useState(false);
  const [savedRecs, setSavedRecs] = useState<string[]>([]);
  const [access, setAccess] = useState<CoachAccess | 'checking'>('checking');
  const signedIn = usesAccountForCoach();

  // Signed-in users: ask the server whether this account has coach access (re-checked each visit).
  useFocusEffect(
    useCallback(() => {
      if (!usesAccountForCoach()) return;
      checkCoachAccess().then((a) => {
        setAccess(a);
        if (a === 'enabled' && useStore.getState().coachStatus === 'no_access') useStore.getState().set({ coachStatus: undefined });
      });
    }, []),
  );

  const send = async (msg: string) => {
    const m = msg.trim();
    if (!m || sending) return;
    setError(null);
    setText('');
    s.addCoachMessage({ role: 'user', text: m });
    setSending(true);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const { reply, remember } = await askCoach(m);
      useStore.getState().addCoachMessage({ role: 'assistant', text: reply, remember: remember.length ? remember : undefined });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const refreshPlan = async () => {
    setError(null);
    setPlanning(true);
    try {
      s.set({ plan: await generatePlan() });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPlanning(false);
    }
  };

  const plan = s.plan;
  if (signedIn) {
    if (access === 'no_access' || s.coachStatus === 'no_access') {
      return <CoachNotSetUp insetTop={insets.top} variant="no_access" username={s.account?.username} />;
    }
    if (access === 'signed_out') return <CoachNotSetUp insetTop={insets.top} variant="session_expired" />;
    if (!hasConsent('ai_coach', s.consents)) return <CoachConsent insetTop={insets.top} />;
  } else {
    const configured = isCoachConfigured(s.server);
    if (!configured) return <CoachNotSetUp insetTop={insets.top} variant="signed_out" />;
    if (s.coachStatus === 'unauthorized') return <CoachNotSetUp insetTop={insets.top} variant="wrong_password" />;
  }

  const week = plan ? planWeek(plan, s.workouts) : null;
  const notes = (s.profile.notes ?? '').trim();

  return (
    <LinearGradient colors={gradients.screen} style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={{ paddingTop: insets.top + space(4), paddingHorizontal: space(5), paddingBottom: space(6) }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <TopBar>
            <Eyebrow>Coach</Eyebrow>
          </TopBar>
          <Display style={{ marginTop: space(2) }}>
            Your coach, in <Italic>your pocket.</Italic>
          </Display>

          {/* This week: the plan as an ordered checklist, not tied to weekdays */}
          <Card tone="bone" style={{ marginTop: space(6), gap: space(3) }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={styles.weekTitle}>{week ? `This week · ${week.done} of ${week.items.length} done` : 'This week'}</Text>
              {plan ? (
                <Pressable onPress={() => setShowPlan((v) => !v)} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.weekEdit}>{showPlan ? 'Close' : 'Edit'}</Text>
                </Pressable>
              ) : null}
            </Row>
            {week ? (
              <>
                <Row gap={2} style={{ alignItems: 'flex-start' }}>
                  {week.items.map((it, i) => (
                    <View key={i} style={{ flex: 1, alignItems: 'center', gap: space(1) }}>
                      <View
                        accessibilityLabel={`${it.title}, ${it.done ? 'done' : i === week.next ? 'up next' : 'to do'}`}
                        style={[styles.box, it.done ? styles.boxDone : i === week.next ? styles.boxNext : styles.boxTodo]}
                      >
                        {it.done ? (
                          <Icon name="checkmark" size={16} color={colors.latte} />
                        ) : i === week.next ? (
                          <Text style={styles.boxNextText}>Next</Text>
                        ) : null}
                      </View>
                      <Text style={styles.boxLabel} numberOfLines={1}>
                        {shortTitle(it.title)}
                      </Text>
                    </View>
                  ))}
                </Row>
                <Text style={styles.weekLine}>
                  {week.next >= 0 ? (
                    <>
                      <Text style={{ fontFamily: fonts.bodyBold }}>
                        Up next: {week.items[week.next].title},{' '}
                        {plannedMinutes(week.items[week.next].title, week.items[week.next].exercises.length, s.workouts)} min.
                      </Text>{' '}
                      {firstSentence(plan!.recovery)} {weekLeftLine(week.items.length - week.done, daysLeftInWeek())}
                    </>
                  ) : (
                    <Text style={{ fontFamily: fonts.bodyBold }}>All {week.items.length} done this week.</Text>
                  )}
                </Text>
                {week.next >= 0 && week.items[week.next].exercises.length ? (
                  <Button
                    variant="accent"
                    title={`Start ${week.items[week.next].title}`}
                    icon="play"
                    onPress={() => {
                      const r = week.items[week.next];
                      router.push(`/workout/${startPlannedWorkout(r.title, r.exercises.map(toPlanned))}`);
                    }}
                  />
                ) : null}
              </>
            ) : (
              <Body muted>Your coach reads your goals, workouts, steps, sleep and recovery to build your week.</Body>
            )}
            {!plan ? <Button title="Build my plan" icon="sparkles" loading={planning} onPress={refreshPlan} /> : null}
          </Card>

          {plan && showPlan ? (
            <Card style={{ marginTop: space(3), gap: space(3) }}>
              <H2>{plan.headline}</H2>
              <Body muted>{plan.focus}</Body>
              <View style={styles.stepBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.small}>Suggested step goal</Text>
                  <Text style={styles.stepNum}>{plan.stepGoal.toLocaleString()}</Text>
                </View>
                {plan.stepGoal !== s.profile.stepGoal ? (
                  <Button small title="Use it" variant="secondary" onPress={() => s.updateProfile({ stepGoal: plan.stepGoal })} />
                ) : (
                  <Text style={[styles.small, { color: colors.latte }]}>Active ✓</Text>
                )}
              </View>
              {plan.recommendations.map((r, i) => (
                <View key={i} style={styles.rec}>
                  <Text style={styles.recTitle}>
                    {i + 1}. {r.title}
                  </Text>
                  <Text style={styles.recWhy}>{r.why}</Text>
                  {r.exercises.length ? (
                    <>
                      <Text style={styles.recEx}>{r.exercises.map(exerciseLabel).join(' · ')}</Text>
                      <Row gap={2} style={{ marginTop: space(2) }}>
                        <Button
                          small
                          title="Start"
                          icon="play"
                          onPress={() => router.push(`/workout/${startPlannedWorkout(r.title, r.exercises.map(toPlanned))}`)}
                        />
                        <Button
                          small
                          variant="secondary"
                          title={savedRecs.includes(r.title) ? 'Saved ✓' : 'Save to my workouts'}
                          disabled={savedRecs.includes(r.title)}
                          onPress={() => {
                            saveToCoachFolder(r.title, r.exercises.map(toPlanned));
                            setSavedRecs((x) => [...x, r.title]);
                          }}
                        />
                      </Row>
                    </>
                  ) : null}
                </View>
              ))}
              {plan.suggestedTargets?.length ? (
                <View style={styles.rec}>
                  <Text style={styles.recTitle}>Suggested targets</Text>
                  {plan.suggestedTargets.map((t, k) => (
                    <View key={k} style={{ marginTop: space(2), gap: space(1) }}>
                      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream }}>
                        {t.title} · {t.weeks} week{t.weeks === 1 ? '' : 's'}
                      </Text>
                      <Text style={styles.recWhy}>{t.why}</Text>
                      <Button
                        small
                        variant="secondary"
                        icon="flag-outline"
                        title="Add target"
                        onPress={() =>
                          router.push({
                            pathname: '/target-new',
                            params: {
                              kind: t.kind,
                              title: t.title,
                              exercise: t.exercise ?? '',
                              value: String(t.target_value),
                              weeks: String(t.weeks),
                            },
                          })
                        }
                      />
                    </View>
                  ))}
                </View>
              ) : null}
              <Button title="Refresh plan" icon="sparkles" variant="secondary" loading={planning} onPress={refreshPlan} />
            </Card>
          ) : null}

          {/* Safety, tied to what's in the profile */}
          <Card style={{ marginTop: space(3) }} onPress={() => router.push('/you')}>
            <Row gap={3} style={{ alignItems: 'flex-start' }}>
              <View style={{ marginTop: 3 }}>
                <Icon name="sparkles" size={14} color={colors.brass} />
              </View>
              <Text style={styles.safety}>
                {notes ? (
                  <>
                    You noted <Text style={{ fontFamily: fonts.bodyBold, color: colors.cream }}>{notes}</Text>. Your coach plans around it.
                    If anything hurts, check with your doctor before pushing through.
                  </>
                ) : (
                  'No injuries or limits noted. Add any so your coach plans around them.'
                )}
              </Text>
            </Row>
          </Card>

          {/* Chat */}
          <Row style={{ justifyContent: 'flex-end', marginTop: space(5), marginBottom: space(3) }}>
            <Row gap={4}>
              <Pressable onPress={() => router.push('/coach-memory')} hitSlop={10} accessibilityRole="link">
                <Text style={[styles.small, { color: colors.latte }]}>
                  Memory{s.profile.coachMemory?.length ? ` (${s.profile.coachMemory.length})` : ''}
                </Text>
              </Pressable>
              {s.coach.length ? (
                <Pressable onPress={s.clearCoach} hitSlop={10}>
                  <Text style={[styles.small, { color: colors.latte }]}>Clear</Text>
                </Pressable>
              ) : null}
            </Row>
          </Row>

          <View style={{ gap: space(3) }}>
            {s.coach.map((m) => (
              <View key={m.id} style={{ gap: space(2) }}>
                <View style={[styles.bubble, m.role === 'user' ? styles.user : styles.assistant]}>
                  <Text style={[styles.bubbleText, m.role === 'user' && { color: colors.onBone }]}>{m.text}</Text>
                </View>
                {m.remember?.map((r) => (
                  <View key={r} style={styles.remember}>
                    <Text style={styles.rememberText}>
                      Remember this? <Text style={{ color: colors.cream }}>“{r}”</Text>
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Save"
                      hitSlop={8}
                      onPress={() => {
                        const err = rememberThis(r, 'chat');
                        if (err) setError(err);
                        useStore.getState().dismissSuggestion(m.id, r);
                      }}
                    >
                      <Text style={styles.rememberSave}>Save</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Not now"
                      hitSlop={8}
                      onPress={() => useStore.getState().dismissSuggestion(m.id, r)}
                    >
                      <Text style={styles.rememberNo}>Not now</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ))}
            {sending ? (
              <View style={[styles.bubble, styles.assistant, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
                <ActivityIndicator color={colors.latte} size="small" />
                <Text style={styles.small}>Thinking…</Text>
              </View>
            ) : null}
          </View>

          {error ? (
            <Card style={{ marginTop: space(4), borderColor: 'rgba(196,106,94,0.4)' }}>
              <Body style={{ color: colors.sand, fontSize: 14 }}>{error}</Body>
            </Card>
          ) : null}
          <CoachDisclaimer style={{ marginTop: space(5) }} />
        </ScrollView>

        <View style={{ marginBottom: Platform.OS === 'ios' ? 92 : 72 }}>
          {/* Quick asks */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: space(2), paddingHorizontal: space(4), paddingBottom: space(2) }}
          >
            {PROMPTS.map((p) => (
              <Pressable
                key={p.label}
                accessibilityRole="button"
                accessibilityHint={p.ask}
                disabled={sending}
                onPress={() => {
                  tap();
                  send(p.ask);
                }}
                style={styles.chip}
              >
                <Text style={styles.chipText}>{p.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Composer */}
          <View style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Message your coach…"
              placeholderTextColor={colors.textFaint}
              style={styles.input}
              multiline={Platform.OS !== 'web'}
              onSubmitEditing={() => send(text)}
              blurOnSubmit={false}
            />
            <Dictate onText={(spoken) => setText((t) => appendDictation(t, spoken))} label="a message" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              onPress={() => send(text)}
              disabled={!text.trim() || sending}
              style={[styles.send, (!text.trim() || sending) && { opacity: 0.4 }]}
            >
              <Icon name="arrow-up" size={18} color={colors.cream} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

type PlanItem = CoachPlan['recommendations'][number] & { done: boolean };

/** The week's plan as an ordered checklist: each workout is done once a finished workout this week has its name. */
function planWeek(plan: CoachPlan, workouts: Workout[], now = new Date()) {
  const start = new Date(now);
  start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  const titles = workouts.filter((w) => w.finishedAt && new Date(w.startedAt) >= start).map((w) => w.title.trim().toLowerCase());
  const items: PlanItem[] = plan.recommendations.map((r) => {
    const i = titles.indexOf(r.title.trim().toLowerCase());
    if (i >= 0) titles.splice(i, 1);
    return { ...r, done: i >= 0 };
  });
  return { items, done: items.filter((x) => x.done).length, next: items.findIndex((x) => !x.done) };
}

function shortTitle(t: string) {
  return t.split(/[,:&·(-]/)[0].trim();
}

function firstSentence(t: string) {
  const m = t.trim().match(/^.*?[.!?](\s|$)/);
  return (m ? m[0] : t).trim();
}

function weekLeftLine(toGo: number, daysLeft: number) {
  const d = `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`;
  if (toGo > daysLeft) return `${toGo} to go and only ${d}, so double up where you can.`;
  if (toGo === 1) return `${d} to finish it.`;
  return `${d} to finish all ${toGo}.`;
}

type Locked = 'signed_out' | 'session_expired' | 'no_access' | 'wrong_password';

const LOCKED: Record<Locked, { eyebrow: string; title: string; body: string; cta: string; to: '/account' | '/you' }> = {
  signed_out: {
    eyebrow: 'Coach not set up',
    title: 'Sign in to use your coach',
    body: 'The AI coach is invite-only and works through your rep. account. Sign in, then ask whoever shared rep. with you to switch on coach access.',
    cta: 'Sign in or create an account',
    to: '/account',
  },
  session_expired: {
    eyebrow: 'Signed out',
    title: 'Sign in again',
    body: 'Your sign-in expired on this device. Sign in again to keep using the coach.',
    cta: 'Sign in',
    to: '/account',
  },
  no_access: {
    eyebrow: 'Invite-only',
    title: 'Ask for coach access',
    body: 'Your account doesn’t have the AI coach switched on yet. To keep costs in check it’s invite-only — ask the person who shared rep. with you to turn it on.',
    cta: 'View my account',
    to: '/account',
  },
  wrong_password: {
    eyebrow: 'Coach locked',
    title: 'That coach password isn’t working',
    body: 'The coach password saved on this phone was rejected — it may have been changed. Signing in with a rep. account is the easier way in.',
    cta: 'Go to coach settings',
    to: '/you',
  },
};

/** First use of the coach (REP-6): say exactly what's sent to Anthropic, and only continue with a yes. */
function CoachConsent({ insetTop }: { insetTop: number }) {
  return (
    <LinearGradient colors={gradients.screen} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insetTop + space(4), paddingHorizontal: space(5), paddingBottom: space(28) }}>
        <TopBar>
          <Eyebrow>Your coach</Eyebrow>
        </TopBar>
        <Display style={{ marginTop: space(2) }}>
          Before we <Italic>start.</Italic>
        </Display>
        <Card style={{ marginTop: space(6), gap: space(3) }}>
          <CoachConsentBody />
          <Body muted style={{ fontSize: 13 }}>
            Not now? Everything else in rep. works without it.
          </Body>
        </Card>
      </ScrollView>
    </LinearGradient>
  );
}

/** Shown when the coach isn't available to this person yet. */
function CoachNotSetUp({ insetTop, variant, username }: { insetTop: number; variant: Locked; username?: string }) {
  const v = LOCKED[variant];
  return (
    <LinearGradient colors={gradients.screen} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insetTop + space(4), paddingHorizontal: space(5), paddingBottom: space(28) }}>
        <TopBar>
          <Eyebrow>Your coach</Eyebrow>
        </TopBar>
        <Display style={{ marginTop: space(2) }}>
          Trainer in <Italic>your pocket.</Italic>
        </Display>
        <Card style={{ marginTop: space(6), gap: space(3) }}>
          <Row gap={2}>
            <Icon name="lock-closed-outline" size={15} color={colors.latte} />
            <Eyebrow color={colors.latte}>{v.eyebrow}</Eyebrow>
          </Row>
          <H2>{v.title}</H2>
          <Body muted>{v.body}</Body>
          {variant === 'no_access' && username ? (
            <Body style={{ fontSize: 14 }}>
              Tell them your username: <Text style={{ fontFamily: fonts.bodyBold, color: colors.cream }}>@{username}</Text>
            </Body>
          ) : null}
          <Body muted style={{ fontSize: 13 }}>
            Everything else — workouts, PRs, weigh-ins, goals and challenges — works without it.
          </Body>
          <Button title={v.cta} icon="arrow-forward" style={{ marginTop: space(2) }} onPress={() => router.push(v.to)} />
          {variant === 'signed_out' ? (
            <Button title="I have a coach password instead" variant="ghost" small onPress={() => router.push('/you')} />
          ) : null}
        </Card>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  small: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted },
  stepBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.22)',
    borderRadius: radius.md,
    padding: space(4),
  },
  stepNum: { fontFamily: fonts.display, fontSize: 28, color: colors.cream },
  rec: { backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: radius.md, padding: space(4), gap: space(1) },
  recTitle: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream },
  recWhy: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  recEx: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte, marginTop: space(1) },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: space(4),
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  promptText: { fontFamily: fonts.body, fontSize: 14, color: colors.text, flex: 1, marginRight: space(2) },
  bubble: { padding: space(4), borderRadius: radius.lg, maxWidth: '88%' },
  user: { alignSelf: 'flex-end', backgroundColor: colors.latte, borderBottomRightRadius: 6 },
  assistant: { alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 6 },
  remember: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space(3), paddingHorizontal: space(1) },
  rememberText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.textMuted, flexShrink: 1 },
  rememberSave: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.cream, textDecorationLine: 'underline' },
  rememberNo: { fontFamily: fonts.body, fontSize: 13, color: colors.textFaint },
  weekTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onBone },
  weekEdit: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onBoneMuted },
  weekLine: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.onBone },
  box: { alignSelf: 'stretch', height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  boxDone: { backgroundColor: colors.card },
  boxNext: { backgroundColor: colors.burgundy },
  boxTodo: { borderWidth: 1.5, borderColor: 'rgba(111,95,77,0.45)' },
  boxNextText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.cream },
  boxLabel: { fontFamily: fonts.body, fontSize: 12, color: colors.onBoneMuted },
  safety: { flex: 1, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.textMuted },
  chip: {
    paddingHorizontal: space(4),
    paddingVertical: space(2),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(232,224,210,0.28)',
  },
  chipText: { fontFamily: fonts.body, fontSize: 13, color: colors.text },
  bubbleText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.text },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space(2),
    marginHorizontal: space(4),
    padding: space(2),
    paddingLeft: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    flex: 1,
    color: colors.cream,
    fontFamily: fonts.body,
    fontSize: 15,
    maxHeight: 120,
    paddingVertical: space(2.5),
    outlineStyle: 'none' as never,
  },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.burgundy, alignItems: 'center', justifyContent: 'center' },
});
