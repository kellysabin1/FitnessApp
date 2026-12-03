import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Button, Display, Eyebrow, Heart, Italic, Row, Screen } from '@/src/components/ui';
import { LegalLinks, PickUsername, SignIn } from './account';
import { hasCoreConsent } from '@/src/consent';
import { useStore } from '@/src/store';
import { finishSetup } from '@/src/social/invite';
import { colors, fonts, space } from '@/src/theme';

/**
 * First screen of the app. No account needed: "Get started" goes to the terms + health-data agreement,
 * then onboarding, and everything stays on the phone. An account is asked for later, only for the AI
 * coach, Oura, reminders, friends & challenges and backup (or here, to sign back in on a new phone).
 * - Signed up but no @username yet → pick one, then onboarding (or Today).
 * - Opened a challenge invite → an account is needed to join, so the sign-up form comes first.
 */
export default function Welcome() {
  const account = useStore((s) => s.account);
  const onboarded = useStore((s) => s.onboarded);
  const hasLocalData = useStore((s) => s.onboarded || s.workouts.length > 0);
  const suggested = useStore((s) => s.account?.displayName || s.profile.name);
  const invite = useStore((s) => s.pendingInvite);
  const [form, setForm] = useState<'up' | 'in' | null>(invite ? 'up' : null);

  const next = () => (useStore.getState().onboarded ? finishSetup() : router.replace('/onboarding'));
  const start = () => {
    const st = useStore.getState();
    if (!hasCoreConsent(st.consents)) router.replace('/consent');
    else if (!st.onboarded) router.replace('/onboarding');
    else finishSetup();
  };

  if (account?.username) {
    if (!onboarded) return <Redirect href="/onboarding" />;
    return invite ? <Redirect href={{ pathname: '/join/[code]', params: { code: invite } }} /> : <Redirect href="/" />;
  }
  if (account) return <PickUsername suggested={suggested ?? ''} onDone={next} padTop />;

  const brand = (
    <Row gap={3}>
      <Heart size={26} />
      <Text style={{ fontFamily: fonts.display, fontSize: 30, color: colors.cream }}>rep.</Text>
    </Row>
  );

  if (form) {
    return (
      <SignIn
        padTop
        initialMode={form}
        intro={
          <View style={{ gap: space(4) }}>
            {brand}
            {invite ? (
              <>
                <Eyebrow>You’re invited</Eyebrow>
                <Body muted>Challenges need an account so your friends can see your workouts. Create one (or sign in) to join.</Body>
              </>
            ) : (
              <Body muted>Sign in to pick up where you left off. Your account brings back your workouts, goals and progress.</Body>
            )}
            {!invite ? <Button title="Back" variant="ghost" small onPress={() => setForm(null)} /> : null}
          </View>
        }
      />
    );
  }

  return (
    <Screen padTop contentStyle={{ gap: space(5) }}>
      {brand}
      {hasLocalData ? (
        <>
          <Eyebrow>Welcome back</Eyebrow>
          <Display>
            Your workouts are <Italic>still here.</Italic>
          </Display>
          <Body muted>Everything you logged is on this phone. Carry on, or sign in to back it up to your account.</Body>
        </>
      ) : (
        <>
          <Eyebrow>Welcome</Eyebrow>
          <Display>
            Train smarter. <Italic>Get stronger.</Italic>
          </Display>
          <Body muted>
            No account needed to start. Your workouts, body measurements and health data stay on this phone until you choose to make an
            account for backup, the AI coach or training with friends.
          </Body>
        </>
      )}
      <Button title={hasLocalData ? 'Continue' : 'Get started'} onPress={start} />
      <Button title="I have an account — sign in" variant="secondary" onPress={() => setForm('in')} />
      <LegalLinks />
    </Screen>
  );
}
