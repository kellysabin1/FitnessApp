import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Body, Button, Card, Eyebrow, Field, H2, Icon, Row, Screen } from '@/src/components/ui';
import { hasConsent, recordConsent } from '@/src/consent';
import { deleteAccount, downloadExport } from '@/src/social/account-data';
import { useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

/** REP-5 / REP-6: see and control what rep. holds about you. */
export default function YourData() {
  const consents = useStore((s) => s.consents);
  const account = useStore((s) => s.account);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const coachOn = hasConsent('ai_coach', consents);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setMsg(null);
    try {
      const done = await fn();
      if (done) setMsg({ text: done, ok: true });
    } catch (e) {
      setMsg({ text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen padTop={false} contentStyle={{ gap: space(3), paddingBottom: space(16) }}>
      <Card tone="bone" style={{ gap: space(3) }}>
        <View style={{ gap: 2 }}>
          <Text style={styles.boneTitle}>Your body stats are never shared</Text>
          <Text style={styles.boneSub}>Not with friends, not with challenge members. Never sold.</Text>
        </View>
        <Button
          icon="download-outline"
          title="Download all my data"
          loading={busy === 'export'}
          disabled={!account}
          onPress={() => run('export', async () => `Saved ${await downloadExport()}`)}
        />
      </Card>

      {msg ? <Body style={{ fontSize: 14, color: msg.ok ? colors.latte : colors.sand }}>{msg.text}</Body> : null}

      <Group title="What you share">
        <ShareRow
          first
          title="Workouts with friends"
          sub="You choose, per workout"
          right={<Text style={styles.sub}>Off by default</Text>}
        />
        <ShareRow
          title="Challenge workouts & steps"
          sub="Only with members, only on challenge days. Leave a challenge to stop."
          right={<Text style={styles.sub}>{hasConsent('challenge_sharing', consents) ? 'On' : 'Off'}</Text>}
        />
        <ShareRow
          title="AI coach"
          sub={coachOn ? `Sends your log to Anthropic to answer you · since ${when(consents.ai_coach?.at)}` : 'Off'}
          right={
            <Switch
              value={coachOn}
              accessibilityLabel="AI coach"
              disabled={busy === 'ai'}
              onValueChange={(on) =>
                on
                  ? router.push('/coach')
                  : run('ai', async () => {
                      await recordConsent('ai_coach', false);
                      return 'AI coach turned off. Nothing more is sent to Anthropic.';
                    })
              }
              trackColor={{ false: colors.bgRaised, true: colors.burgundy }}
              thumbColor={colors.cream}
              {...({ activeThumbColor: colors.cream } as object)}
            />
          }
        />
      </Group>

      <Group title="Agreements">
        <ShareRow
          first
          title="Terms & Privacy Policy"
          sub={hasConsent('terms_privacy', consents) ? `Agreed ${when(consents.terms_privacy?.at)}` : 'Not yet'}
          onPress={() => router.push('/privacy')}
          right={<Icon name="chevron-forward" size={16} color={colors.textMuted} />}
        />
        <ShareRow
          title="Health data"
          sub={hasConsent('health_data', consents) ? `Agreed ${when(consents.health_data?.at)}` : 'Not yet'}
          onPress={() => router.push('/health-privacy')}
          right={<Icon name="chevron-forward" size={16} color={colors.textMuted} />}
        />
        <ShareRow
          title="Terms of Use"
          onPress={() => router.push('/terms')}
          right={<Icon name="chevron-forward" size={16} color={colors.textMuted} />}
        />
      </Group>

      {!deleting ? (
        <Pressable
          accessibilityRole="button"
          disabled={!account}
          onPress={() => setDeleting(true)}
          style={{ alignSelf: 'center', padding: space(3), marginTop: space(3) }}
        >
          <Text style={styles.delete}>Delete my account</Text>
        </Pressable>
      ) : (
        <Card style={{ gap: space(3), marginTop: space(3), borderColor: 'rgba(99,58,56,0.6)' }}>
          <H2 style={{ fontSize: 20 }}>Delete my account</H2>
          <Body muted style={{ fontSize: 13 }}>
            Permanently deletes your account and everything in it, including challenges you created. This can’t be undone. Download your
            data first if you want a copy.
          </Body>
          <Field
            label="Your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
          />
          <Field
            label="Type DELETE to confirm"
            voice={false}
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            placeholder="DELETE"
          />
          <Button
            variant="danger"
            title="Permanently delete my account"
            loading={busy === 'delete'}
            disabled={!password || confirmText.trim() !== 'DELETE'}
            onPress={() =>
              run('delete', async () => {
                await deleteAccount(password);
                router.replace('/welcome');
              })
            }
          />
          <Button small variant="ghost" title="Cancel" onPress={() => setDeleting(false)} />
        </Card>
      )}
    </Screen>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space(2), marginTop: space(3) }}>
      <Eyebrow>{title}</Eyebrow>
      <Card style={{ paddingVertical: space(1) }}>{children}</Card>
    </View>
  );
}

function ShareRow({
  title,
  sub,
  right,
  onPress,
  first,
}: {
  title: string;
  sub?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  first?: boolean;
}) {
  const body = (
    <Row style={[{ paddingVertical: space(3.5), gap: space(3) }, !first && { borderTopWidth: 1, borderTopColor: colors.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={label}>{title}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      {right}
    </Row>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

const label = { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream } as const;

const styles = StyleSheet.create({
  boneTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.onBone },
  boneSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.onBoneMuted },
  sub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 2 },
  delete: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.danger },
});
