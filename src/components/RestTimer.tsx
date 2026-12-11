import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Row, tap } from './ui';
import { colors, fonts, radius, space } from '../theme';
import { mmss } from '../workoutMath';

export type Rest = { endsAt: number; total: number; exName: string; next?: string };

/** Bone countdown between sets: −15s / +15s / Skip, and a way to turn the timer off. */
export function RestTimer({
  rest,
  onChange,
  onDone,
  onTurnOff,
}: {
  rest: Rest;
  onChange: (r: Rest) => void;
  onDone: () => void;
  onTurnOff: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  useEffect(() => {
    if (left > 0) return;
    tap();
    onDone();
  }, [left, onDone]);
  const shift = (sec: number) => {
    const endsAt = Math.max(Date.now(), rest.endsAt + sec * 1000);
    onChange({ ...rest, endsAt, total: Math.max(1, rest.total + sec) });
  };
  const pct = Math.min(1, left / Math.max(1, rest.total));

  return (
    <Card tone="bone" style={{ padding: space(4) }} accessibilityLabel={`Rest timer, ${mmss(left)} left`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <Text style={styles.eyebrow}>REST</Text>
          <Text style={styles.time}>{mmss(left)}</Text>
        </View>
        <Row gap={2}>
          <Small label="−15s" onPress={() => shift(-15)} />
          <Small label="+15s" onPress={() => shift(15)} />
          <Small label="Skip" onPress={onDone} strong />
        </Row>
      </Row>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${pct * 100}%` }]} />
      </View>
      <Row style={{ justifyContent: 'space-between', marginTop: space(2) }}>
        <Text style={styles.next} numberOfLines={1}>
          {rest.next ? `Next: ${rest.next}` : rest.exName}
        </Text>
        <Pressable onPress={onTurnOff} hitSlop={8} accessibilityRole="button">
          <Text style={styles.off}>Turn off</Text>
        </Pressable>
      </Row>
    </Card>
  );
}

function Small({ label, onPress, strong }: { label: string; onPress: () => void; strong?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label === 'Skip' ? 'Skip rest' : label}
      style={[styles.small, strong && { backgroundColor: colors.onBone }]}
    >
      <Text style={[styles.smallText, strong && { color: colors.cream }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontFamily: fonts.bodyMedium, fontSize: 10, letterSpacing: 1.4, color: colors.onBoneMuted },
  time: { fontFamily: fonts.display, fontSize: 36, color: colors.onBone },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(43,33,28,0.13)', marginTop: space(3), overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.burgundy },
  next: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.onBoneMuted },
  off: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.onBone, textDecorationLine: 'underline' },
  small: {
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(43,33,28,0.3)',
  },
  smallText: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.onBone },
});
