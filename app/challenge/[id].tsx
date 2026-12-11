import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, Divider, Empty, Eyebrow, H2, Icon, Row, Screen, SectionHeader, tap } from '@/src/components/ui';
import {
  type Challenge,
  feed as loadFeed,
  type FeedItem,
  leaderboard as loadBoard,
  type LeaderRow,
  leaveChallenge,
  deleteChallenge,
  listFriendships,
  nudge,
  type Profile,
  REACTIONS,
  toggleReaction,
  getChallenge,
  inviteFriendToChallenge,
  pendingInvites,
  TASK_POINTS,
} from '@/src/social/api';
import { notifyActivity, notifyInvite } from '@/src/social/push';
import { DailyTasks } from '@/src/social/DailyTasks';
import { TaskTracker } from '@/src/social/TaskTracker';
import { Person } from '@/src/social/Person';
import { shareInvite } from '@/src/social/share';
import { healthForDate, todayKey, useStore } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';
import { addExercisesByName } from '@/src/workoutActions';

export default function ChallengeScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const me = useStore((s) => s.account?.userId);
  const workouts = useStore((s) => s.workouts);
  const health = useStore((s) => s.health);
  const startWorkout = useStore((s) => s.startWorkout);
  const [c, setC] = useState<Challenge | null | undefined>(undefined);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState<string | null>(fresh ? 'Challenge created — invite your friends below ✨' : null);
  const [err, setErr] = useState<string | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [ticks, setTicks] = useState(0);

  const load = useCallback(() => {
    if (!id) return;
    getChallenge(id)
      .then(setC)
      .catch((e) => setErr((e as Error).message));
    loadBoard(id)
      .then(setBoard)
      .catch(() => {});
    loadFeed(id)
      .then(setItems)
      .catch(() => {});
    pendingInvites(id)
      .then((ids) => setInvited(new Set(ids)))
      .catch(() => {});
  }, [id]);
  useFocusEffect(load);

  if (c === undefined)
    return <Screen padTop={false}>{err ? <Body style={{ color: colors.sand }}>{err}</Body> : <Body muted>Loading…</Body>}</Screen>;
  if (c === null)
    return (
      <Screen padTop={false}>
        <Body muted>This challenge doesn’t exist, or you’re no longer in it.</Body>
      </Screen>
    );

  const today = todayKey();
  const dayNum = Math.floor((+new Date(today + 'T12:00') - +new Date(c.starts_on + 'T12:00')) / 86400000) + 1;
  const totalDays = Math.floor((+new Date(c.ends_on + 'T12:00') - +new Date(c.starts_on + 'T12:00')) / 86400000) + 1;
  const status = today < c.starts_on ? 'Starts soon' : today > c.ends_on ? 'Finished' : `Day ${dayNum} of ${totalDays}`;
  const running = today >= c.starts_on && today <= c.ends_on;
  const memberIds = new Set(board.map((r) => r.user_id));
  const mySteps = healthForDate(health, today).steps;
  const invitable = friends.filter((f) => !memberIds.has(f.id));
  // what gets you to the next place up
  const myIdx = board.findIndex((r) => r.user_id === me);
  const ahead = myIdx > 0 ? board[myIdx - 1] : undefined;
  const gap = ahead ? ahead.points - board[myIdx].points : 0;
  const moveUp = !running
    ? ''
    : myIdx === 0 && board.length > 1
      ? `You’re in first by ${board[0].points - board[1].points} points. Keep logging to stay there.`
      : ahead
        ? `${gap} point${gap === 1 ? '' : 's'} behind ${ahead.display_name || ahead.username}. ${
            c.score_workouts
              ? `${Math.max(1, Math.ceil((gap + 1) / 10))} workout${Math.ceil((gap + 1) / 10) > 1 ? 's' : ''}${c.score_steps ? ' and your step goal' : ''} moves you up.`
              : c.score_steps
                ? 'Hit your step goal every day to move up.'
                : 'Tick off today’s goals to move up.'
          }`
        : '';

  const donePlan = (title: string) =>
    workouts.some(
      (w) =>
        w.finishedAt &&
        w.planItem === title &&
        todayKey(new Date(w.startedAt)) >= c.starts_on &&
        todayKey(new Date(w.startedAt)) <= c.ends_on,
    );

  const startPlan = (title: string, exercises: string[]) => {
    const wid = startWorkout(title, title);
    addExercisesByName(wid, exercises);
    router.push(`/workout/${wid}`);
  };

  const invite = async () => {
    const r = await shareInvite(c.invite_code, c.name);
    if (r === 'copied') setToast('Invite link copied');
  };

  const openAdd = async () => {
    setShowAdd((v) => !v);
    if (!friends.length) {
      const fs = await listFriendships().catch(() => []);
      setFriends(fs.filter((f) => f.status === 'accepted').map((f) => f.other));
    }
  };

  const poke = async (to?: string) => {
    try {
      const aid = await nudge(c.id, to);
      notifyActivity([aid]);
      setToast(to ? 'Nudge sent' : 'Nudged the whole group');
      load();
    } catch (e) {
      const msg = (e as Error).message;
      // the database allows one nudge per person (or one for the group) an hour
      setErr(/row-level security/i.test(msg) ? 'Already nudged in the last hour. Give them a moment.' : msg);
    }
  };

  const leave = () => {
    const go = () =>
      leaveChallenge(c.id)
        .then(() => router.back())
        .catch((e) => setErr(e.message));
    if (Platform.OS === 'web') {
      if (confirm(`Leave “${c.name}”?`)) go();
    } else
      Alert.alert('Leave challenge?', c.name, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Leave', style: 'destructive', onPress: go },
      ]);
  };

  const isCreator = c.created_by === me;
  const remove = () => {
    const go = () =>
      deleteChallenge(c.id)
        .then(() => router.back())
        .catch((e) => setErr(e.message));
    const others = Math.max(0, board.length - 1);
    const msg = `This deletes “${c.name}” for everyone${others ? ` (${others} other member${others > 1 ? 's' : ''})` : ''}, including the leaderboard and feed. Everyone keeps their own workouts.`;
    if (Platform.OS === 'web') {
      if (confirm(`${msg}\n\nDelete challenge?`)) go();
    } else
      Alert.alert('Delete challenge?', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: go },
      ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <Screen padTop={false}>
        <Card tone="burgundy">
          <Eyebrow color={colors.latte}>{running ? `${status} · ${totalDays - dayNum} to go` : status}</Eyebrow>
          <H2 style={{ fontSize: 30, marginTop: space(1) }}>{c.name}</H2>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${Math.round(Math.min(1, Math.max(0, dayNum / totalDays)) * 100)}%` }]} />
          </View>
          <Row style={{ justifyContent: 'space-between', marginTop: space(2) }}>
            <Text style={styles.muted}>{c.mode === 'plan' ? 'Only plan workouts count' : 'Any workout counts'}</Text>
            <Row gap={4}>
              <Pressable onPress={openAdd} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>{showAdd ? 'Hide friends' : '+ Invite a friend'}</Text>
              </Pressable>
              <Pressable onPress={invite} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share invite link">
                <Text style={styles.link}>Invite</Text>
              </Pressable>
            </Row>
          </Row>
          {showAdd ? (
            <View style={{ marginTop: space(2) }}>
              {invitable.length === 0 ? (
                <Body muted style={{ fontSize: 13 }}>
                  All your friends are already in. Add friends from the Friends tab first.
                </Body>
              ) : (
                <>
                  <Body muted style={{ fontSize: 13 }}>
                    They’ll get an invite to accept — nothing of theirs is shared until they join.
                  </Body>
                  {invitable.map((f) => (
                    <View key={f.id} style={{ paddingVertical: space(2) }}>
                      <Person
                        name={f.display_name}
                        username={f.username}
                        right={
                          invited.has(f.id) ? (
                            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textFaint }}>Invited</Text>
                          ) : (
                            <Button
                              small
                              title="Invite"
                              onPress={() =>
                                inviteFriendToChallenge(c.id, f.id)
                                  .then(() => {
                                    setInvited((prev) => new Set(prev).add(f.id));
                                    setToast(`Invite sent to ${f.display_name || '@' + f.username}`);
                                    notifyInvite(c.id, f.id);
                                  })
                                  .catch((e) => setErr(e.message))
                              }
                            />
                          )
                        }
                      />
                    </View>
                  ))}
                </>
              )}
            </View>
          ) : null}
          {c.tasks?.length && running ? (
            <View
              style={{
                marginTop: space(4),
                paddingTop: space(3),
                borderTopWidth: 1,
                borderTopColor: 'rgba(232,224,210,0.14)',
                gap: space(2),
              }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={[styles.muted, { color: colors.cream, fontFamily: fonts.bodyMedium }]}>Today’s goals</Text>
                <Text style={styles.muted}>{`+${TASK_POINTS} pts each`}</Text>
              </Row>
              <DailyTasks
                c={c}
                compact
                onChanged={() => {
                  setTicks((n) => n + 1);
                  load();
                }}
              />
            </View>
          ) : null}
        </Card>
        {c.description ? <Body style={{ fontSize: 15, marginTop: space(3) }}>{c.description}</Body> : null}
        {toast ? <Body style={{ color: colors.latte, fontSize: 14, marginTop: space(2) }}>{toast}</Body> : null}
        {err ? <Body style={{ color: colors.sand, fontSize: 14, marginTop: space(2) }}>{err}</Body> : null}

        {/* Leaderboard */}
        <Card tone="bone" style={{ marginTop: space(4), paddingHorizontal: space(4) }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: space(2) }}>
            <Text style={styles.boneTitle}>Leaderboard</Text>
            <Row gap={4}>
              {running && board.length > 1 ? (
                <Pressable onPress={() => poke()} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.boneLink}>Nudge everyone</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setShowRules((v) => !v)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="How scoring works"
              >
                <Row gap={1}>
                  <Icon name="information-circle-outline" size={16} color={colors.onBoneMuted} />
                  <Text style={styles.boneMuted}>Scoring</Text>
                </Row>
              </Pressable>
            </Row>
          </Row>
          {showRules ? <ScoringRules c={c} /> : null}
          {board.map((r, i) => {
            const isMe = r.user_id === me;
            const line = [
              c.score_workouts ? `${r.workouts} ${c.mode === 'plan' ? 'plan workouts' : 'workouts'}` : '',
              c.score_steps ? `${compactNum(Number(r.steps))} steps` : '',
              c.score_streaks ? `${r.current_streak}-day streak` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <View key={r.user_id} style={[styles.boardRow, isMe && styles.meRow]}>
                <Pressable
                  onPress={() => setOpenRow((o) => (o === r.user_id ? null : r.user_id))}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.points} points — show breakdown`}
                >
                  <Row gap={3}>
                    <Text style={styles.rank}>{i + 1}</Text>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{(r.display_name || r.username).slice(0, 1).toUpperCase()}</Text>
                    </View>
                    <Text style={styles.name} numberOfLines={1}>
                      {isMe ? 'You' : r.display_name || r.username}
                    </Text>
                    <Text style={styles.pts}>{`${r.points} pts`}</Text>
                    <Icon name={openRow === r.user_id ? 'chevron-up' : 'chevron-down'} size={14} color={colors.onBoneMuted} />
                  </Row>
                </Pressable>
                <Row style={{ marginLeft: 22 + 36 + space(6), marginTop: 2, justifyContent: 'space-between' }}>
                  <Text style={[styles.boneMuted, { flex: 1 }]} numberOfLines={1}>
                    {line}
                  </Text>
                  {running && !isMe ? (
                    <Pressable
                      onPress={() => poke(r.user_id)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Nudge ${r.display_name || r.username}`}
                    >
                      <Text style={styles.boneLink}>Nudge</Text>
                    </Pressable>
                  ) : null}
                </Row>
                {openRow === r.user_id ? <Breakdown r={r} c={c} /> : null}
              </View>
            );
          })}
          {moveUp ? <Text style={styles.moveUp}>{moveUp}</Text> : null}
        </Card>

        {c.tasks?.length && today >= c.starts_on ? (
          <View style={{ marginTop: space(3) }}>
            <TaskTracker c={c} version={ticks} />
          </View>
        ) : null}

        {/* Steps */}
        {c.score_steps && running ? (
          <>
            <SectionHeader title="Today’s steps" />
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <View>
                  <Text style={{ fontFamily: fonts.display, fontSize: 30, color: colors.cream }}>
                    {mySteps != null ? mySteps.toLocaleString() : '—'}
                  </Text>
                  <Body muted style={{ fontSize: 13 }}>
                    Goal {c.step_goal.toLocaleString()}
                  </Body>
                </View>
                <Button
                  small
                  variant="secondary"
                  title={mySteps != null ? 'Update' : 'Log steps'}
                  onPress={() => router.push('/log-steps')}
                />
              </Row>
            </Card>
          </>
        ) : null}

        {/* Shared plan */}
        {c.plan.length ? (
          <>
            <SectionHeader title={c.mode === 'plan' ? 'The plan · only these count' : 'Group plan · +5 bonus'} />
            <View style={{ gap: space(3) }}>
              {c.plan.map((p) => {
                const done = donePlan(p.title);
                return (
                  <Card key={p.title}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <View style={{ flex: 1, marginRight: space(3) }}>
                        <H2 style={{ fontSize: 20 }}>{p.title}</H2>
                        <Body muted numberOfLines={1} style={{ fontSize: 13 }}>
                          {p.exercises.join(' · ')}
                        </Body>
                      </View>
                      {done ? (
                        <Row gap={1}>
                          <Icon name="checkmark-circle" color={colors.latte} />
                          <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted }}>Done</Text>
                        </Row>
                      ) : running ? (
                        <Button small title="Start" onPress={() => startPlan(p.title, p.exercises)} />
                      ) : null}
                    </Row>
                  </Card>
                );
              })}
            </View>
          </>
        ) : null}

        {/* Feed */}
        <SectionHeader title="Activity" />
        {items.length === 0 ? (
          <Empty icon="sparkles-outline" title="Quiet so far" text="Finished workouts show up here for everyone in the challenge." />
        ) : (
          <View style={{ gap: space(3) }}>
            {items.map((it) => (
              <FeedCard key={it.id} it={it} me={me!} board={board} onChanged={load} />
            ))}
          </View>
        )}

        <Divider />
        {isCreator ? (
          <Button title="Delete challenge" icon="trash-outline" variant="danger" small onPress={remove} />
        ) : (
          <Button title="Leave challenge" variant="ghost" small onPress={leave} />
        )}
      </Screen>
    </>
  );
}

/** Where someone's points came from — always sums to their total (computed in the database). */
function Breakdown({ r, c }: { r: LeaderRow; c: Challenge }) {
  const planOnly = c.mode === 'plan';
  const rows = [
    c.score_workouts && { label: planOnly ? 'Plan workouts' : 'Workouts', detail: `${r.workouts} × 10`, pts: r.pts_workouts },
    c.score_steps && {
      label: 'Steps',
      detail: `${Number(r.steps).toLocaleString()} steps${r.goal_days ? ` · goal hit ${r.goal_days}×` : ''}`,
      pts: r.pts_steps,
    },
    c.score_streaks && { label: 'Streaks', detail: `${r.streak_days} streak day${r.streak_days === 1 ? '' : 's'} × 3`, pts: r.pts_streaks },
    !planOnly && c.score_plan && c.plan.length > 0 && { label: 'Plan bonus', detail: `${r.plan_done} × 5`, pts: r.pts_plan },
    (c.tasks?.length ?? 0) > 0 && { label: 'Daily tasks', detail: `${r.tasks_done} × ${TASK_POINTS}`, pts: r.pts_tasks },
  ].filter(Boolean) as { label: string; detail: string; pts: number }[];
  return (
    <View
      style={{
        marginTop: space(3),
        marginLeft: 22 + space(3),
        padding: space(3),
        borderRadius: radius.md,
        backgroundColor: 'rgba(43,33,28,0.07)',
        gap: space(2),
      }}
    >
      {rows.map((x) => (
        <Row key={x.label} style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onBone }}>{x.label}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.onBoneMuted }}>{x.detail}</Text>
          </View>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.onBone }}>{x.pts}</Text>
        </Row>
      ))}
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(43,33,28,0.2)' }} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onBoneMuted }}>Total</Text>
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.onBone }}>{r.points}</Text>
      </Row>
    </View>
  );
}

/** Plain-language scoring rules for this challenge's settings. */
function ScoringRules({ c }: { c: Challenge }) {
  const planOnly = c.mode === 'plan';
  const lines = [
    c.score_workouts && `${planOnly ? 'Each plan workout' : 'Each workout'} = 10 points (up to 2 a day).`,
    c.score_steps &&
      `Every 1,000 steps = 1 point (up to 20 a day), plus 5 bonus points on days you reach ${c.step_goal.toLocaleString()} steps.`,
    c.score_streaks &&
      `Streaks: 3 points for each active day in a row after the first. Active = ${planOnly ? 'a plan workout' : 'a workout'}${c.score_steps ? ' or hitting the step goal' : ''}.`,
    !planOnly && c.score_plan && c.plan.length > 0 && 'Group plan bonus: +5 for each workout from the plan.',
    planOnly && 'Only workouts from the group plan count toward points.',
    (c.tasks?.length ?? 0) > 0 && `Daily tasks: ${TASK_POINTS} points for each task you tick off each day (${c.tasks.join(', ')}).`,
  ].filter(Boolean) as string[];
  return (
    <View
      style={{ marginBottom: space(3), gap: space(2), padding: space(3), borderRadius: radius.md, backgroundColor: 'rgba(43,33,28,0.07)' }}
    >
      <Eyebrow>How scoring works</Eyebrow>
      {lines.map((l) => (
        <Body key={l} muted style={{ fontSize: 13 }}>
          • {l}
        </Body>
      ))}
    </View>
  );
}

function FeedCard({ it, me, board, onChanged }: { it: FeedItem; me: string; board: LeaderRow[]; onChanged: () => void }) {
  const who = it.who?.display_name || it.who?.username || 'Someone';
  const nameOf = (uid: string) => {
    const r = board.find((b) => b.user_id === uid);
    return uid === me ? 'you' : r?.display_name || r?.username || 'someone';
  };
  const text =
    it.kind === 'workout'
      ? `${who} ${it.payload.logged ? 'logged' : 'finished'} ${it.payload.title ?? 'a workout'}${it.payload.duration_min ? ` · ${it.payload.duration_min} min` : ''}`
      : it.kind === 'joined'
        ? `${who} joined the challenge`
        : it.kind === 'created'
          ? `${who} started the challenge`
          : it.kind === 'nudge'
            ? it.payload.to
              ? `${who} nudged ${nameOf(it.payload.to)}`
              : `${who} nudged everyone`
            : `${who} logged steps`;

  const counts = REACTIONS.map((e) => ({
    e,
    n: it.reactions.filter((r) => r.emoji === e).length,
    mine: it.reactions.some((r) => r.emoji === e && r.user_id === me),
  }));

  return (
    <Card style={{ padding: space(4) }}>
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream }}>{text}</Text>
      {it.payload.plan_item ? (
        <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.latte, marginTop: 2 }}>✓ Group plan</Text>
      ) : null}
      <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textFaint, marginTop: 2 }}>
        {new Date(it.created_at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
      </Text>
      {it.kind === 'workout' ? (
        <Row gap={2} style={{ marginTop: space(3), flexWrap: 'wrap' }}>
          {counts.map(({ e, n, mine }) => (
            <Pressable
              key={e}
              onPress={() => {
                tap();
                toggleReaction(it, e)
                  .then(onChanged)
                  .catch(() => {});
              }}
              style={{
                paddingHorizontal: space(3),
                paddingVertical: space(1.5),
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: mine ? 'rgba(216,193,166,0.45)' : colors.line,
                backgroundColor: mine ? colors.burgundy : colors.bgRaised,
              }}
            >
              <Text style={{ fontSize: 14, color: colors.cream }}>
                {e}
                {n ? ` ${n}` : ''}
              </Text>
            </Pressable>
          ))}
        </Row>
      ) : null}
    </Card>
  );
}

const compactNum = (n: number) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(232,224,210,0.16)', marginTop: space(3), overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.latte },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  link: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.cream, textDecorationLine: 'underline' },
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.onBone },
  boneMuted: { fontFamily: fonts.body, fontSize: 12, color: colors.onBoneMuted },
  boneLink: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.onBone, textDecorationLine: 'underline' },
  boardRow: { paddingVertical: space(3), paddingHorizontal: space(2), borderRadius: radius.md },
  meRow: { backgroundColor: 'rgba(43,33,28,0.08)' },
  rank: { width: 22, fontFamily: fonts.bodyBold, fontSize: 17, color: colors.onBone },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.onBone, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.display, fontSize: 17, color: colors.cream },
  name: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.onBone },
  pts: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onBone },
  moveUp: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.burgundy, marginTop: space(3), paddingHorizontal: space(2) },
});
