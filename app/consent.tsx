import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Checkbox, TextLink } from '@/src/components/Checkbox';
import { Body, Button, Display, Eyebrow, Heart, Italic, Row, Screen } from '@/src/components/ui';
import { hasCoreConsent, recordConsent } from '@/src/consent';
import { useStore } from '@/src/store';
import { space } from '@/src/theme';

/**
 * Before anything is stored: asked of everyone starting rep. (with or without an account), once of accounts
 * created before consent was recorded, and again if the terms change materially.
 */
export default function Consent() {
  const consents = useStore((s) => s.consents);
  const onboarded = useStore((s) => s.onboarded);
  const signedIn = useStore((s) => !!s.account?.username);
  // someone who already agreed once and is being asked again (vs. someone brand new)
  const askedBefore = useStore((s) => s.onboarded && !!s.account);
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);
  const [busy, setBusy] = useState(false);
  if (hasCoreConsent(consents) && !busy) return <Redirect href={onboarded ? '/' : '/onboarding'} />;

  return (
    <Screen contentStyle={{ gap: space(5) }}>
      <Row gap={2}>
        <Heart size={14} />
        <Eyebrow>Your data, your call</Eyebrow>
      </Row>
      {askedBefore ? (
        <>
          <Display>
            A quick <Italic>check-in.</Italic>
          </Display>
          <Body muted>
            rep. now has a Privacy Policy and Terms of Use, and asks clearly before storing health data. Nothing about how your data is used
            has changed — this just puts it in writing.
          </Body>
        </>
      ) : (
        <>
          <Display>
            Before you <Italic>start.</Italic>
          </Display>
          <Body muted>
            {signedIn
              ? 'Your workouts and health data are kept on this phone and backed up to your account.'
              : 'Without an account, your workouts and health data are kept only on this phone. They leave it only if you make an account (to back them up) or turn on the AI coach.'}
          </Body>
        </>
      )}
      <View style={{ gap: space(4) }}>
        <Checkbox checked={terms} onChange={setTerms} label="I agree to the Terms of Use and Privacy Policy, and I’m 16 or older">
          I agree to the <TextLink title="Terms of Use" onPress={() => router.push('/terms')} /> and{' '}
          <TextLink title="Privacy Policy" onPress={() => router.push('/privacy')} />, and I’m 16 or older.
        </Checkbox>
        <Checkbox checked={health} onChange={setHealth} label="I consent to rep. storing my health and fitness data">
          I consent to rep. storing my health and fitness data (workouts, body measurements, steps, and wearable data if I connect it) to
          run the app for me, as described in the{' '}
          <TextLink title="Consumer Health Data Privacy Policy" onPress={() => router.push('/health-privacy')} />. It’s never sold.
        </Checkbox>
      </View>
      <Button
        title="Continue"
        disabled={!(terms && health)}
        loading={busy}
        onPress={async () => {
          setBusy(true);
          await recordConsent('terms_privacy');
          await recordConsent('health_data');
          router.replace(useStore.getState().onboarded ? '/' : '/onboarding');
        }}
      />
      {askedBefore ? (
        <Body muted style={{ fontSize: 13 }}>
          Don’t agree? You can download your data or delete your account instead.{' '}
          <TextLink title="Privacy & your data" onPress={() => router.push('/your-data')} />
        </Body>
      ) : null}
    </Screen>
  );
}
