import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { sendCode, shareSplit, stopSharing } from '../splitShare';
import { colors, fonts, space } from '../theme';
import type { Split } from '../training';
import { Body, Button, Card, Row } from './ui';

/** "Share with friends": a 6-character code that copies the workouts, exercises and set counts. */
export function ShareSplitCard({ split }: { split: Split }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const first = useRef(true);

  // keep the shared copy in step with edits (same code; never re-saves the split itself)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!split.shareCode) return;
    const t = setTimeout(() => void shareSplit(split).catch(() => {}), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the split changes
  }, [split.updatedAt]);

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
    <Card style={{ marginTop: space(3), gap: space(2) }}>
      <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream }}>Share with friends</Text>
      <Body muted style={{ fontSize: 13 }}>
        Friends get the workouts, exercises and number of sets — never your weights or reps.
      </Body>
      {split.shareCode ? (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text
              selectable
              accessibilityLabel={`Share code ${split.shareCode.split('').join(' ')}`}
              style={{ fontFamily: fonts.display, fontSize: 34, letterSpacing: 6, color: colors.cream }}
            >
              {split.shareCode}
            </Text>
            <Button
              small
              icon="share-outline"
              title="Send code"
              loading={busy === 'send'}
              onPress={() =>
                run('send', async () => ((await sendCode(split.shareCode!, split.name)) === 'copied' ? 'Code copied.' : undefined))
              }
            />
          </Row>
          <Body muted style={{ fontSize: 12 }}>
            Changes you make here reach the shared copy automatically.
          </Body>
          <Button
            small
            variant="ghost"
            title="Stop sharing"
            loading={busy === 'stop'}
            onPress={() => run('stop', async () => (await stopSharing(split), 'Sharing stopped. Copies friends already made stay theirs.'))}
          />
        </>
      ) : (
        <Button
          small
          variant="secondary"
          icon="people-outline"
          title="Get a share code"
          loading={busy === 'share'}
          disabled={!split.workouts.length}
          onPress={() => run('share', async () => void (await shareSplit(split)))}
        />
      )}
      {msg ? <Body style={{ fontSize: 13, color: msg.ok ? colors.latte : colors.sand }}>{msg.text}</Body> : null}
    </Card>
  );
}
