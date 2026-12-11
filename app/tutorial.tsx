// "How rep. works": four short, visual cards. Offered on Today until it's been seen,
// and always available from Profile → How rep. works.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, Display, Icon, type IconName, Italic, Row, Screen } from '@/src/components/ui';
import { useStore } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';

interface Slide {
  name: string;
  title: string;
  accent: string;
  line: string;
  tip: { icon: IconName; text: string };
  Visual: () => React.ReactElement;
}

export const SLIDES: Slide[] = [
  {
    name: 'Tick every set',
    title: 'Tick every',
    accent: 'set.',
    line: 'Only ticked sets count toward your stats, bests and challenge points.',
    tip: { icon: 'arrow-up', text: 'LAST shows what you did before. Beat it.' },
    Visual: SetVisual,
  },
  {
    name: 'Your split',
    title: 'Your split,',
    accent: 'in order.',
    line: 'Work through your workouts in order. Today always shows what’s up next.',
    tip: { icon: 'mic-outline', text: 'Hands busy? Tap the mic and say the set.' },
    Visual: SplitVisual,
  },
  {
    name: 'Progress & targets',
    title: 'Watch it',
    accent: 'add up.',
    line: 'Set a target with a date and see if you’re on pace every week.',
    tip: { icon: 'lock-closed-outline', text: 'Your body stats are only ever visible to you.' },
    Visual: TargetVisual,
  },
  {
    name: 'Friends & coach',
    title: 'Keep each other',
    accent: 'going.',
    line: 'Challenge friends, and ask your coach for a plan built around your log.',
    tip: { icon: 'notifications-outline', text: 'A reminder nudges you if you haven’t logged by your time.' },
    Visual: FriendsVisual,
  },
];

export default function Tutorial() {
  const [i, setI] = useState(0);
  const set = useStore((s) => s.set);
  const slide = SLIDES[i];
  const last = i === SLIDES.length - 1;
  const done = () => {
    set({ tutorialSeen: true });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen contentStyle={{ gap: space(5), paddingBottom: space(12) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View
          accessible
          accessibilityLabel={`${i + 1} of ${SLIDES.length} · ${slide.name}`}
          style={{ flexDirection: 'row', gap: space(1.5) }}
        >
          {SLIDES.map((_, k) => (
            <View key={k} style={[styles.dot, k === i && styles.dotOn]} />
          ))}
        </View>
        <Text onPress={done} style={styles.skip} accessibilityRole="button">
          Skip
        </Text>
      </Row>
      <Display>
        {slide.title} <Italic>{slide.accent}</Italic>
      </Display>
      <Body muted style={{ fontSize: 16, lineHeight: 23 }}>
        {slide.line}
      </Body>
      <slide.Visual />
      <Card tone="bone" style={{ paddingVertical: space(3.5) }}>
        <Row gap={3}>
          <Icon name={slide.tip.icon} size={16} color={colors.onBone} />
          <Text style={styles.tip}>{slide.tip.text}</Text>
        </Row>
      </Card>
      <View style={{ gap: space(2), marginTop: space(6) }}>
        <Button variant="accent" title={last ? 'Got it' : 'Next'} onPress={() => (last ? done() : setI(i + 1))} />
        {i > 0 ? <Button title="Back" variant="ghost" small onPress={() => setI(i - 1)} /> : null}
      </View>
    </Screen>
  );
}

function SetVisual() {
  const row = (n: number, reps: string, ticked: boolean) => (
    <Row gap={2} style={[styles.setRow, ticked && { backgroundColor: 'rgba(232,224,210,0.13)' }]}>
      <Text style={styles.setNum}>{n}</Text>
      <Text style={styles.setLast}>150×8</Text>
      <View style={styles.cell}>
        <Text style={styles.cellText}>155</Text>
      </View>
      <View style={styles.cell}>
        <Text style={styles.cellText}>{reps}</Text>
      </View>
      <View style={[styles.tick, ticked && styles.tickOn]}>
        {ticked ? <Icon name="checkmark" size={16} color={colors.onBone} /> : null}
      </View>
    </Row>
  );
  return (
    <Card style={{ gap: space(2) }}>
      <Text style={styles.cardTitle}>Hip Thrust</Text>
      {row(1, '8', true)}
      {row(2, '', false)}
    </Card>
  );
}

function SplitVisual() {
  const rows: [string, string][] = [
    ['Glutes', 'Done'],
    ['Upper', 'Done'],
    ['Full body', 'Up next'],
    ['Pilates', 'Then'],
  ];
  return (
    <Card style={{ paddingVertical: space(1) }}>
      {rows.map(([t, st], k) => (
        <Row key={t} style={[{ justifyContent: 'space-between', paddingVertical: space(3) }, k > 0 && styles.line]}>
          <Text style={[styles.rowText, st === 'Up next' && { fontFamily: fonts.bodyBold }]}>{t}</Text>
          <Text style={[styles.rowSub, st === 'Up next' && { color: colors.cream }]}>{st === 'Done' ? '✓ Done' : st}</Text>
        </Row>
      ))}
    </Card>
  );
}

function TargetVisual() {
  return (
    <Card style={{ gap: space(3) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={styles.cardTitle}>Hip thrust</Text>
        <Text style={styles.rowSub}>On track</Text>
      </Row>
      <Text style={styles.rowText}>128 of 135 lb</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: '82%' }]} />
      </View>
    </Card>
  );
}

function FriendsVisual() {
  const rows: [string, string][] = [
    ['You', '84 pts'],
    ['Bestie', '79 pts'],
    ['Sam', '61 pts'],
  ];
  return (
    <Card tone="burgundy" style={{ gap: space(2) }}>
      <Text style={styles.cardTitle}>75-day balance · Day 12</Text>
      {rows.map(([n, p], k) => (
        <Row key={n} style={{ justifyContent: 'space-between' }}>
          <Text style={styles.rowText}>
            {k + 1}. {n}
          </Text>
          <Text style={styles.rowSub}>{p}</Text>
        </Row>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
  dotOn: { width: 18, backgroundColor: colors.latte },
  skip: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.textMuted },
  tip: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.onBone },
  cardTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.cream },
  setRow: { alignItems: 'center', padding: space(2), borderRadius: radius.md },
  setNum: { width: 20, fontFamily: fonts.bodyBold, fontSize: 15, color: colors.cream, textAlign: 'center' },
  setLast: { width: 48, fontFamily: fonts.body, fontSize: 12, color: colors.textMuted },
  cell: { flex: 1, height: 40, borderRadius: radius.sm, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.cream },
  tick: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: colors.latte, borderColor: colors.latte },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { fontFamily: fonts.body, fontSize: 15, color: colors.text },
  rowSub: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.bgRaised, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.latte },
});
