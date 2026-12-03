// Anything that asks the AI coach (AI split, target plan…) sits behind this gate, so nobody fills in a
// form and only then hears the coach isn't allowed or isn't switched on for them. If it just needs their
// OK, they can give it right here without leaving the page.
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { checkCoachAccess, isCoachConfigured, usesAccountForCoach } from '../api';
import { hasConsent, recordConsent } from '../consent';
import { useStore } from '../store';
import { colors, space } from '../theme';
import { CoachDisclaimer } from './CoachSafety';
import { Body, Button, Card, Eyebrow, H2, Icon, Row } from './ui';

/** What the coach sends to Anthropic — shown wherever someone is asked to allow it. */
export const COACH_DATA_ITEMS = [
  'Your profile: name, age, sex, height, goals, experience, equipment, injuries or preferences you’ve typed in, and anything you’ve saved for the coach to remember',
  'Weight and body-fat entries, and your targets and current split',
  'Your recent workouts and estimated maxes',
  'A 7-day summary from connected wearables (sleep, heart rate, HRV, steps)',
  'What you type in the chat — and, if rep. can’t understand a set you log by voice on its own, that one sentence',
];

/** The consent text and "Allow the AI coach" button (records the consent; the caller re-renders). */
export function CoachConsentBody() {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Row gap={2}>
        <Icon name="shield-checkmark-outline" size={15} color={colors.latte} />
        <Eyebrow color={colors.latte}>What the coach uses</Eyebrow>
      </Row>
      <Body>
        Who sees your sleep, HRV and the rest: only Anthropic’s Claude AI, to write each answer. It isn’t used to train AI models, and
        rep.’s server doesn’t keep a copy.
      </Body>
      <Body muted style={{ fontSize: 14 }}>
        Each time you ask the coach something, rep. sends this to Anthropic so the answer fits you:
      </Body>
      {COACH_DATA_ITEMS.map((t) => (
        <Body key={t} muted style={{ fontSize: 14 }}>
          · {t}
        </Body>
      ))}
      <Body muted style={{ fontSize: 13 }}>
        Anthropic processes it only for rep., and its commercial terms don’t allow training on it. Your chat stays on this phone. You can
        turn the coach off any time in You → Privacy & your data.
      </Body>
      <CoachDisclaimer />
      <Button
        title="Allow the AI coach"
        icon="checkmark"
        loading={busy}
        style={{ marginTop: space(2) }}
        onPress={async () => {
          setBusy(true);
          await recordConsent('ai_coach');
          setBusy(false);
        }}
      />
      <Button title="Read the Privacy Policy" variant="ghost" small onPress={() => router.push('/privacy')} />
    </>
  );
}

export type CoachGateState = 'checking' | 'ready' | 'consent' | 'no_access' | 'signed_out' | 'not_set_up';

/** Can this person use the AI coach right now — and if not, why? */
export function useCoachGate(): CoachGateState {
  const consented = useStore((s) => hasConsent('ai_coach', s.consents));
  const coachStatus = useStore((s) => s.coachStatus);
  const server = useStore((s) => s.server);
  const viaAccount = usesAccountForCoach();
  const [access, setAccess] = useState<'checking' | 'enabled' | 'no_access' | 'signed_out' | 'unreachable'>('checking');

  useEffect(() => {
    if (!viaAccount) return;
    let live = true;
    checkCoachAccess().then((a) => live && setAccess(a));
    return () => {
      live = false;
    };
  }, [viaAccount]);

  if (!viaAccount) {
    if (!isCoachConfigured(server) || coachStatus === 'unauthorized') return 'not_set_up';
    return consented ? 'ready' : 'consent';
  }
  if (access === 'no_access' || coachStatus === 'no_access') return 'no_access';
  if (access === 'signed_out') return 'signed_out';
  if (!consented) return 'consent';
  if (access === 'checking') return 'checking';
  // 'unreachable': let them try — the request itself will say what's wrong
  return 'ready';
}

/**
 * Shows `children` only once the coach can actually be used. Otherwise explains why, asks for consent
 * in place, and offers `alternatives` (e.g. "use a ready-made split instead").
 */
export function CoachGate({ children, alternatives }: { children: ReactNode; alternatives?: ReactNode }) {
  const state = useCoachGate();
  const username = useStore((s) => s.account?.username);

  if (state === 'ready')
    return (
      <>
        {children}
        <CoachDisclaimer style={{ marginTop: space(3) }} />
      </>
    );
  if (state === 'checking')
    return (
      <Row gap={2}>
        <ActivityIndicator color={colors.latte} />
        <Body muted style={{ fontSize: 13 }}>
          Checking your coach…
        </Body>
      </Row>
    );
  if (state === 'consent')
    return (
      <Card tone="satin" style={{ gap: space(3) }}>
        <H2>First, allow the AI coach</H2>
        <CoachConsentBody />
        {alternatives}
      </Card>
    );

  const copy = {
    no_access: {
      title: 'The AI coach isn’t on for your account yet',
      body: `It’s invite-only for now — ask the person who shared rep. with you to switch it on${username ? ` for @${username}` : ''}.`,
    },
    signed_out: { title: 'Sign in again to use the coach', body: 'Your sign-in expired on this device.' },
    not_set_up: { title: 'Sign in to use the coach', body: 'The AI coach works with a rep. account (You → Account).' },
  }[state];
  return (
    <Card tone="satin" style={{ gap: space(3) }}>
      <Row gap={2}>
        <Icon name="lock-closed-outline" size={15} color={colors.latte} />
        <Eyebrow color={colors.latte}>Your coach</Eyebrow>
      </Row>
      <H2>{copy.title}</H2>
      <Body muted>{copy.body}</Body>
      {state !== 'no_access' ? <Button small title="Go to my account" onPress={() => router.push('/account')} /> : null}
      {alternatives}
    </Card>
  );

  const copy = {
    no_access: {
      title: 'The AI coach isn’t on for your account yet',
      body: `It’s invite-only for now — ask the person who shared rep. with you to switch it on${username ? ` for @${username}` : ''}.`,
    },
    signed_out: { title: 'Sign in again to use the coach', body: 'Your sign-in expired on this device.' },
    not_set_up: { title: 'Sign in to use the coach', body: 'The AI coach works with a rep. account (You → Account).' },
  }[state];
  return (
    <Card tone="satin" style={{ gap: space(3) }}>
      <Row gap={2}>
        <Icon name="lock-closed-outline" size={15} color={colors.latte} />
        <Eyebrow color={colors.latte}>Your coach</Eyebrow>
      </Row>
      <H2>{copy.title}</H2>
      <Body muted>{copy.body}</Body>
      {state !== 'no_access' ? (
        <Button
          small
          title={state === 'not_set_up' ? 'Create an account or sign in' : 'Go to my account'}
          onPress={() => router.push('/account')}
        />
      ) : null}
      {alternatives}
    </Card>
  );
}
