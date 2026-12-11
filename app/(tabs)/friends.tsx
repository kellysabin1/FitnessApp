import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, Display, Empty, Eyebrow, H2, Icon, Italic, Row, Screen, SectionHeader } from '@/src/components/ui';
import { socialEnabled } from '@/src/config';
import { PushPrompt } from '@/src/social/PushPrompt';
import { Person } from '@/src/social/Person';
import {
  acceptChallengeInvite,
  acceptFriend,
  type Challenge,
  type ChallengeInvite,
  declineChallengeInvite,
  type Friendship,
  listFriendships,
  myChallengeInvites,
  myChallenges,
  removeFriendship,
  friendFeed,
  leaderboard,
  type LeaderRow,
  type FriendPost,
  toggleLike,
} from '@/src/social/api';
import { friendLink, shareText } from '@/src/social/share';
import { todayKey, useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';
import { TopBar } from '@/src/components/ProfileAvatar';

export default function Friends() {
  const account = useStore((s) => s.account);

  if (!socialEnabled()) {
    return (
      <Screen>
        <Header />
        <Empty
          icon="people-outline"
          title="Almost ready"
          text="Friends & challenges switch on once the rep. account server is connected."
        />
      </Screen>
    );
  }

  if (!account?.username) {
    return (
      <Screen>
        <Header />
        <Card style={{ marginTop: space(6), gap: space(3) }}>
          <Eyebrow>Built-in accountability</Eyebrow>
          <H2>Add friends, start a challenge, keep each other going.</H2>
          <Body muted>
            Share workouts and steps with your group, follow the same plan, climb the leaderboard and get a ping when your friends finish a
            workout.
          </Body>
          <Button
            title={account ? 'Finish your profile' : 'Create an account'}
            style={{ marginTop: space(2) }}
            onPress={() => router.push('/account')}
          />
          {!account ? <Button title="I already have one — sign in" variant="ghost" small onPress={() => router.push('/account')} /> : null}
        </Card>
      </Screen>
    );
  }

  return <SignedInFriends />;
}

function Header() {
  return (
    <>
      <TopBar>
        <Eyebrow>Friends</Eyebrow>
      </TopBar>
      <Display style={{ marginTop: space(2) }}>
        Stronger <Italic>together.</Italic>
      </Display>
    </>
  );
}

function SignedInFriends() {
  const [challenges, setChallenges] = useState<Challenge[] | null>(null);
  const [friends, setFriends] = useState<Friendship[] | null>(null);
  const [invites, setInvites] = useState<ChallengeInvite[]>([]);
  const [busyInvite, setBusyInvite] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [posts, setPosts] = useState<FriendPost[] | null>(null);
  const me = useStore((s) => s.account?.userId);
  const liked = (p: FriendPost) => p.friend_likes.some((l) => l.user_id === me);
  const like = (p: FriendPost) => {
    // show it straight away; the server catches up
    setPosts((ps) =>
      (ps ?? []).map((x) =>
        x.id === p.id
          ? { ...x, friend_likes: liked(p) ? x.friend_likes.filter((l) => l.user_id !== me) : [...x.friend_likes, { user_id: me! }] }
          : x,
      ),
    );
    toggleLike(p).catch((e) => setErr((e as Error).message));
  };

  const load = useCallback(() => {
    setErr(null);
    friendFeed()
      .then(setPosts)
      .catch(() => setPosts([])); // feed not available yet → just friends
    myChallenges()
      .then(setChallenges)
      .catch((e) => setErr((e as Error).message));
    listFriendships()
      .then(setFriends)
      .catch((e) => setErr((e as Error).message));
    myChallengeInvites()
      .then(setInvites)
      .catch(() => setInvites([]));
  }, []);

  const answer = async (inv: ChallengeInvite, accept: boolean) => {
    setBusyInvite(inv.challenge_id);
    setErr(null);
    try {
      if (accept) {
        const id = await acceptChallengeInvite(inv.challenge_id);
        router.push({ pathname: '/challenge/[id]', params: { id } });
      } else {
        await declineChallengeInvite(inv.challenge_id);
      }
      load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusyInvite(null);
    }
  };
  useFocusEffect(load);

  const today = todayKey();
  const active = (challenges ?? []).filter((c) => c.ends_on >= today);
  const past = (challenges ?? []).filter((c) => c.ends_on < today);
  const incoming = (friends ?? []).filter((f) => f.status === 'pending' && f.incoming);
  const outgoing = (friends ?? []).filter((f) => f.status === 'pending' && !f.incoming);
  const accepted = (friends ?? []).filter((f) => f.status === 'accepted');

  return (
    <Screen>
      <Header />
      <PushPrompt />
      {err ? (
        <Card style={{ marginTop: space(4) }}>
          <Body style={{ color: colors.sand, fontSize: 14 }}>{err}</Body>
          <Button title="Try again" small variant="secondary" style={{ marginTop: space(3) }} onPress={load} />
        </Card>
      ) : null}

      {invites.length ? (
        <>
          <SectionHeader title="Challenge invites" />
          <View style={{ gap: space(3) }}>
            {invites.map((inv) => (
              <Card key={inv.challenge_id} tone="burgundy" style={{ gap: space(2) }}>
                <Eyebrow color={colors.latte}>{`From ${inv.invited_by_name || '@' + inv.invited_by_username}`}</Eyebrow>
                <H2>{inv.name}</H2>
                <Body muted style={{ fontSize: 13 }}>
                  {`${fmtDay(inv.starts_on)} – ${fmtDay(inv.ends_on)} · ${inv.mode === 'plan' ? 'Group plan' : 'Any workout counts'}`}
                </Body>
                {inv.description ? <Body style={{ fontSize: 14 }}>{inv.description}</Body> : null}
                <Body muted style={{ fontSize: 13 }}>
                  Joining shares your workouts and steps from the challenge dates with its members. Body stats stay private.
                </Body>
                <Row gap={2} style={{ marginTop: space(1) }}>
                  <Button small title="Join challenge" loading={busyInvite === inv.challenge_id} onPress={() => answer(inv, true)} />
                  <Button
                    small
                    variant="ghost"
                    title="Decline"
                    disabled={busyInvite === inv.challenge_id}
                    onPress={() => answer(inv, false)}
                  />
                </Row>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      <SectionHeader
        title={active.length > 1 ? 'Your challenges' : 'Your challenge'}
        action="Join with code"
        onAction={() => router.push('/join')}
      />
      {challenges === null ? (
        <Body muted>Loading…</Body>
      ) : active.length === 0 ? (
        <Card style={{ gap: space(2) }}>
          <Body muted style={{ fontSize: 14 }}>
            No challenge running. Start one from Train, solo or with friends.
          </Body>
          <Button small variant="secondary" title="New challenge" icon="add" onPress={() => router.push('/challenge-new')} />
        </Card>
      ) : (
        <View style={{ gap: space(3) }}>
          {active.map((c) => (
            <ChallengeCard key={c.id} c={c} tone="burgundy" />
          ))}
        </View>
      )}

      <InviteCard />

      {incoming.length ? (
        <>
          <SectionHeader title="Friend requests" />
          <Card style={{ gap: space(1) }}>
            {incoming.map((f) => (
              <Row key={f.requester} style={{ justifyContent: 'space-between', paddingVertical: space(2) }}>
                <Person name={f.other.display_name} username={f.other.username} />
                <Row gap={2}>
                  <Button
                    small
                    title="Accept"
                    onPress={() =>
                      acceptFriend(f.requester)
                        .then(load)
                        .catch((e) => setErr(e.message))
                    }
                  />
                  <Pressable
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Decline request from ${f.other.display_name || '@' + f.other.username}`}
                    onPress={() =>
                      removeFriendship(f)
                        .then(load)
                        .catch((e) => setErr(e.message))
                    }
                  >
                    <Icon name="close" size={18} color={colors.textFaint} />
                  </Pressable>
                </Row>
              </Row>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Activity" action="+ Add friend" onAction={() => router.push('/add-friend')} />
      {friends === null ? (
        <Body muted>Loading…</Body>
      ) : accepted.length === 0 && outgoing.length === 0 ? (
        <Empty icon="person-add-outline" title="No friends yet" text="Send your link, or find friends by name.">
          <Button title="Add a friend" icon="person-add-outline" variant="secondary" onPress={() => router.push('/add-friend')} />
        </Empty>
      ) : (
        <Card style={{ paddingVertical: space(1) }}>
          {(posts ?? []).map((p) => (
            <Row key={p.id} style={styles.row}>
              <Person
                name={p.user_id === me ? 'You' : (p.who?.display_name ?? '')}
                username={p.who?.username ?? ''}
                sub={[p.payload.title, p.payload.sets ? `${p.payload.sets} sets` : '', ago(p.created_at)].filter(Boolean).join(' · ')}
                right={
                  p.user_id === me ? null : (
                    <Pressable
                      onPress={() => like(p)}
                      accessibilityRole="button"
                      accessibilityLabel={liked(p) ? `Unlike ${p.payload.title}` : `Like ${p.payload.title}`}
                      accessibilityState={{ selected: liked(p) }}
                      style={styles.heart}
                    >
                      <Icon name={liked(p) ? 'heart' : 'heart-outline'} size={18} color={colors.cream} />
                    </Pressable>
                  )
                }
              />
            </Row>
          ))}
          {accepted
            .filter((f) => !(posts ?? []).some((p) => p.user_id === f.other.id))
            .map((f) => (
              <Row key={f.other.id} style={styles.row}>
                <Person name={f.other.display_name} username={f.other.username} sub="Nothing shared yet" />
              </Row>
            ))}
          {outgoing.map((f) => (
            <Row key={f.other.id} style={styles.row}>
              <Person
                name={f.other.display_name}
                username={f.other.username}
                sub="Request sent · waiting"
                right={<Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textFaint }}>Requested</Text>}
              />
            </Row>
          ))}
        </Card>
      )}
      <Text style={styles.foot}>Friends see a workout only if you switch on “Share with friends” when you finish it.</Text>

      {past.length ? (
        <>
          <SectionHeader title="Finished challenges" />
          <View style={{ gap: space(3) }}>
            {past.map((c) => (
              <ChallengeCard key={c.id} c={c} tone="default" />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

/** Bone card: share your friend link so people can add you in one tap. */
function InviteCard() {
  const username = useStore((s) => s.account?.username);
  const [msg, setMsg] = useState<string | null>(null);
  if (!username) return null;
  const link = friendLink(username);
  const text = link
    ? `Add me on rep. so we can keep each other going: ${link}`
    : `Add me on rep. so we can keep each other going. I’m @${username}`;
  const share = async () => {
    const r = await shareText(text);
    setMsg(r === 'copied' ? 'Link copied' : r === 'failed' ? `Couldn’t open sharing. ${link || '@' + username}` : null);
  };
  return (
    <Card tone="bone" style={{ marginTop: space(4), gap: space(3) }}>
      <View>
        <Text style={styles.boneTitle}>Bring your people</Text>
        <Text style={styles.boneSub}>Share your link. Friends add you in one tap, no username needed.</Text>
      </View>
      <Row gap={2}>
        <Button small title="Share link" onPress={share} style={{ flex: 1 }} />
        <Button
          small
          variant="secondary"
          title="Messages"
          style={{ flex: 1 }}
          onPress={() => Linking.openURL(`sms:${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(text)}`).catch(share)}
        />
      </Row>
      {msg ? <Text style={styles.boneSub}>{msg}</Text> : null}
    </Card>
  );
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - +new Date(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d}d ago`;
};

const styles = StyleSheet.create({
  row: { paddingVertical: space(3), paddingHorizontal: space(1) },
  heart: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.onBone },
  boneSub: { fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted, marginTop: 2 },
  mini: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.burgundy, alignItems: 'center', justifyContent: 'center' },
  miniText: { fontFamily: fonts.display, fontSize: 14, color: colors.cream },
  leadText: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted, flex: 1 },
  foot: { fontFamily: fonts.body, fontSize: 12, color: colors.textFaint, textAlign: 'center', marginTop: space(3) },
});

function ChallengeCard({ c, tone }: { c: Challenge; tone: 'burgundy' | 'default' }) {
  const me = useStore((s) => s.account?.userId);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  useEffect(() => {
    leaderboard(c.id)
      .then(setBoard)
      .catch(() => {});
  }, [c.id]);
  const today = todayKey();
  const day = (d: string) => +new Date(d + 'T12:00');
  const daysLeft = Math.round((day(c.ends_on) - day(today)) / 86400000);
  const total = Math.round((day(c.ends_on) - day(c.starts_on)) / 86400000) + 1;
  const n = Math.round((day(today) - day(c.starts_on)) / 86400000) + 1;
  const notStarted = c.starts_on > today;
  const myRank = board.findIndex((r) => r.user_id === me) + 1;
  const ord = (k: number) =>
    `${k}${k % 10 === 1 && k !== 11 ? 'st' : k % 10 === 2 && k !== 12 ? 'nd' : k % 10 === 3 && k !== 13 ? 'rd' : 'th'}`;
  const top = board[0];
  const second = board[1];
  const lead =
    top && second && top.points > second.points
      ? `${top.user_id === me ? 'You lead' : `${top.display_name || top.username} leads`} by ${top.points - second.points} pts`
      : board.length > 1
        ? 'Neck and neck'
        : '';
  return (
    <Card tone={tone} onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: c.id } })} accessibilityLabel={c.name}>
      <Eyebrow color={colors.latte}>
        {daysLeft < 0
          ? 'Finished'
          : notStarted
            ? `Starts ${new Date(c.starts_on + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`
            : [`Day ${n} of ${total}`, myRank && board.length > 1 ? `You’re ${ord(myRank)} of ${board.length}` : '']
                .filter(Boolean)
                .join(' · ')}
      </Eyebrow>
      <H2 style={{ marginTop: space(1) }}>{c.name}</H2>
      {board.length ? (
        <Row gap={1.5} style={{ marginTop: space(2) }}>
          {board.slice(0, 5).map((r) => (
            <View key={r.user_id} style={[styles.mini, r.user_id === me && { backgroundColor: colors.latte }]}>
              <Text style={[styles.miniText, r.user_id === me && { color: colors.onBone }]}>
                {(r.display_name || r.username).slice(0, 1).toUpperCase()}
              </Text>
            </View>
          ))}
          {lead ? <Text style={[styles.leadText, { marginLeft: space(2) }]}>{lead}</Text> : null}
        </Row>
      ) : null}
    </Card>
  );
}

const fmtDay = (d: string) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
