// "How rep. works": a short walkthrough of the main features. Offered on Today until it's been seen,
// and always available from You → How rep. works.
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Button, Card, Display, Eyebrow, Icon, type IconName, Italic, Row, Screen } from '@/src/components/ui';
import { useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';

interface Slide {
  icon: IconName;
  eyebrow: string;
  title: string;
  accent: string;
  points: string[];
  tryIt?: { label: string; href: Href };
}

export const SLIDES: Slide[] = [
  {
    icon: 'barbell-outline',
    eyebrow: 'Log a workout',
    title: 'Start, lift,',
    accent: 'tick it off.',
    points: [
      'Start a workout from Today or Train — empty, from a template, or from your split.',
      'Tap ✓ on each set as you finish it. Only ticked sets count — for your stats, your PRs and challenge points.',
      'Tap a set number to mark it as a warm-up (W), a drop set (D) or a set to failure (F). Warm-ups don’t count; “Superset with next exercise” links two moves done back to back.',
      'The “Last time” line shows what you did before; ↑ marks a set that beat it.',
      'Forgot to log live? “Log one I already did” adds it after the fact.',
    ],
    tryIt: { label: 'Go to Train', href: '/train' },
  },
  {
    icon: 'mic-outline',
    eyebrow: 'Hands busy?',
    title: 'Log a set',
    accent: 'by voice.',
    points: [
      'Tap the mic and say it like you’d text it: “squats, 5 reps at 135 pounds” or “ran 3 miles in 30 minutes”.',
      'rep. adds it to the workout in progress — or starts one — and Undo takes it back.',
      'Any text box with a mic can be dictated too.',
    ],
  },
  {
    icon: 'albums-outline',
    eyebrow: 'Splits',
    title: 'Your plan, on',
    accent: 'a rolling order.',
    points: [
      'A split is a set of workouts you rotate through: pick a ready-made one, build your own, or let the coach design it.',
      'Today shows “Up next”. Miss a day and that workout simply waits — nothing gets skipped.',
    ],
    tryIt: { label: 'Make a split', href: '/split-new' },
  },
  {
    icon: 'stats-chart-outline',
    eyebrow: 'Progress',
    title: 'See it',
    accent: 'add up.',
    points: [
      'The Progress tab charts your volume, consistency, strength, PRs, steps and body trends — and compares this week and month with the last.',
      'Set a target (a lift, a weight, steps, workouts a week…) with a timeframe, and see whether you’re on pace.',
      'Your body log is private — never shared with anyone, not even challenge-mates.',
    ],
    tryIt: { label: 'Open Progress', href: '/progress' },
  },
  {
    icon: 'people-outline',
    eyebrow: 'Friends & challenges',
    title: 'Keep each other',
    accent: 'going.',
    points: [
      'Add friends by @username, then start a challenge or pick a built-in one with daily goals.',
      'Invite friends from the challenge — they join only if they accept.',
      'Workouts and steps from the challenge dates count toward the leaderboard. React, nudge, and tick off your daily goals.',
    ],
    tryIt: { label: 'Open Friends', href: '/friends' },
  },
  {
    icon: 'sparkles-outline',
    eyebrow: 'Coach & reminders',
    title: 'A trainer in',
    accent: 'your pocket.',
    points: [
      'The AI coach knows your goals and your log: ask it anything, get a weekly plan, a split, or a plan for a target. (Invite-only for now.)',
      'Turn on a daily reminder (You → Reminders) — it only nudges you if you haven’t logged yet, and rest days skip it.',
    ],
    tryIt: { label: 'Set a reminder', href: '/reminders' },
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
      <Row gap={1.5}>
        {SLIDES.map((_, k) => (
          <View key={k} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: k <= i ? colors.latte : colors.line }} />
        ))}
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Eyebrow>{`${i + 1} of ${SLIDES.length} · ${slide.eyebrow}`}</Eyebrow>
        <Text onPress={done} style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textMuted }} accessibilityRole="button">
          Skip
        </Text>
      </Row>
      <Icon name={slide.icon} size={34} color={colors.latte} />
      <Display>
        {slide.title} <Italic>{slide.accent}</Italic>
      </Display>
      <Card style={{ gap: space(3) }}>
        {slide.points.map((p) => (
          <Row key={p} gap={2} style={{ alignItems: 'flex-start' }}>
            <Text style={{ color: colors.latte, fontFamily: fonts.bodyBold, marginTop: 1 }}>·</Text>
            <Body style={{ flex: 1, fontSize: 15 }}>{p}</Body>
          </Row>
        ))}
      </Card>
      {slide.tryIt ? (
        <Button
          small
          variant="ghost"
          icon="arrow-forward"
          title={slide.tryIt.label}
          onPress={() => {
            set({ tutorialSeen: true });
            router.replace(slide.tryIt!.href);
          }}
        />
      ) : null}
      <View style={{ gap: space(3), marginTop: space(4) }}>
        <Button
          title={last ? 'Got it' : 'Next'}
          icon={last ? 'checkmark' : 'arrow-forward'}
          onPress={() => (last ? done() : setI(i + 1))}
        />
        {i > 0 ? <Button title="Back" variant="ghost" onPress={() => setI(i - 1)} /> : null}
      </View>
    </Screen>
  );
}
