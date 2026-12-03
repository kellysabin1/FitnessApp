import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Body, Button, Display, Eyebrow, Field, Heart, Italic, Row, Screen } from '@/src/components/ui';
import { type EmailLinkResult, finishEmailLink, resendConfirmation } from '@/src/social/api';
import { colors, space } from '@/src/theme';

/**
 * Where the "confirm your email" link lands: rep://auth-callback#access_token=… in the iPhone app, or
 * …/auth-callback#access_token=… on the website. Signs the person in, then carries on with setup.
 */
export default function AuthCallback() {
  // the iPhone app gets the link from the OS; the website reads its own address (once, before we clear it)
  const nativeUrl = Linking.useLinkingURL();
  const [webUrl] = useState(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : null));
  const url = webUrl ?? nativeUrl;
  const [result, setResult] = useState<EmailLinkResult | 'checking'>('checking');
  const handled = useRef<string | null>(null);

  useEffect(() => {
    // don't leave sign-in tokens sitting in the address bar or browser history
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!url || handled.current === url) return;
    handled.current = url;
    finishEmailLink(url)
      .then((r) => {
        setResult(r);
        // signed in: the welcome screen asks for an @username, then onboarding (or straight to Today)
        if (r === 'ok') router.replace('/welcome');
      })
      .catch(() => setResult('bad'));
  }, [url]);

  return (
    <Screen contentStyle={{ gap: space(5) }}>
      <Row gap={2}>
        <Heart size={14} />
        <Eyebrow>Your account</Eyebrow>
      </Row>
      <Display>
        Confirming <Italic>your email.</Italic>
      </Display>
      {result === 'checking' || result === 'ok' ? <Body muted>Signing you in…</Body> : <LinkProblem expired={result === 'expired'} />}
    </Screen>
  );
}

function LinkProblem({ expired }: { expired: boolean }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Body muted>
        {expired
          ? 'This link has expired or was already used. If you already confirmed, just sign in. Otherwise, get a new link below.'
          : 'This link didn’t work. If you already confirmed, just sign in. Otherwise, get a new link below.'}
      </Body>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
      />
      <Button
        title="Send a new link"
        variant="secondary"
        loading={busy}
        disabled={!email.includes('@')}
        onPress={async () => {
          setBusy(true);
          setMsg(null);
          try {
            await resendConfirmation(email);
            setMsg({ text: `Sent to ${email.trim()}. Open it on this phone.`, ok: true });
          } catch (e) {
            setMsg({ text: (e as Error).message });
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button title="Go to sign in" variant="ghost" small onPress={() => router.replace('/account')} />
      {msg ? <Body style={{ fontSize: 14, color: msg.ok ? colors.latte : colors.sand }}>{msg.text}</Body> : null}
    </>
  );
}
