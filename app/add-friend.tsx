import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, Field, Icon, Row, Screen } from '@/src/components/ui';
import { friendLink, shareText } from '@/src/social/share';
import { useStore } from '@/src/store';
import { listFriendships, type Profile, searchUsers, sendFriendRequest } from '@/src/social/api';
import { colors, fonts, space } from '@/src/theme';
import { Person } from '@/src/social/Person';

export default function AddFriend() {
  const { u } = useLocalSearchParams<{ u?: string }>();
  const username = useStore((s) => s.account?.username);
  const [q, setQ] = useState(u ? `@${u}` : '');
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [results, setResults] = useState<Profile[]>([]);
  const [status, setStatus] = useState<Record<string, 'friends' | 'pending'>>({});
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    listFriendships()
      .then((fs) => setStatus(Object.fromEntries(fs.map((f) => [f.other.id, f.status === 'accepted' ? 'friends' : 'pending']))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      searchUsers(q)
        .then(setResults)
        .catch((e) => setErr((e as Error).message));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const add = async (p: Profile) => {
    setErr(null);
    try {
      await sendFriendRequest(p.id);
      setStatus((s) => ({ ...s, [p.id]: 'pending' }));
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <Screen padTop={false} contentStyle={{ gap: space(4) }}>
      {username && !u ? (
        <Card tone="bone" style={{ gap: space(2) }}>
          <Text style={{ fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onBone }}>Your invite link</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted }} numberOfLines={1}>
            {friendLink(username) || `@${username}`}
          </Text>
          <Button
            small
            title="Share link"
            onPress={async () => {
              const link = friendLink(username);
              const r = await shareText(`Add me on rep.: ${link || '@' + username}`);
              setShareMsg(r === 'copied' ? 'Link copied' : null);
            }}
          />
          {shareMsg ? <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted }}>{shareMsg}</Text> : null}
        </Card>
      ) : null}
      <Field
        value={q}
        onChangeText={setQ}
        placeholder="Search by name or @username"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={!u}
      />
      {err ? <Body style={{ color: colors.sand, fontSize: 14 }}>{err}</Body> : null}
      {q.trim().length >= 2 && results.length === 0 ? (
        <Body muted>No one found. Check the spelling, or send them your invite link instead.</Body>
      ) : null}
      <View>
        {results.map((p) => (
          <View key={p.id} style={{ paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <Person
              name={p.display_name}
              username={p.username}
              right={
                status[p.id] ? (
                  <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted }}>
                    {status[p.id] === 'friends' ? 'Friends ✓' : 'Requested'}
                  </Text>
                ) : (
                  <Button small title="Add" onPress={() => add(p)} />
                )
              }
            />
          </View>
        ))}
      </View>
      <Pressable onPress={() => router.push('/join')} accessibilityRole="button" style={{ paddingVertical: space(3) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream }}>Have a challenge code?</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.textMuted }}>Join your friends’ challenge</Text>
          </View>
          <Icon name="chevron-forward" size={16} color={colors.textMuted} />
        </Row>
      </Pressable>
    </Screen>
  );
}
