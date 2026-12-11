// The daily-goals tracker for one challenge: a dot for every day (full = every goal done), plus
// perfect days, the current perfect-day streak and today's count.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Eyebrow, Row } from '../components/ui';
import { todayKey } from '../store';
import { colors, fonts, space } from '../theme';
import { type Challenge, myTaskHistory } from './api';

const addDays = (day: string, n: number) => {
  const d = new Date(day + 'T12:00');
  d.setDate(d.getDate() + n);
  return todayKey(d);
};

export function TaskTracker({ c, version }: { c: Challenge; version: number }) {
  const [done, setDone] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    myTaskHistory(c.id)
      .then(setDone)
      .catch(() => setDone({}));
  }, [c.id, version]);

  const n = c.tasks.length;
  if (!n || !done) return null;
  const today = todayKey();
  const days: string[] = [];
  for (let d = c.starts_on; d <= c.ends_on && days.length < 400; d = addDays(d, 1)) days.push(d);
  const past = days.filter((d) => d <= today);
  const perfect = past.filter((d) => (done[d] ?? 0) >= n).length;
  // perfect-day streak ending today (today not finished yet doesn't break it)
  let streak = 0;
  for (let i = past.length - 1; i >= 0; i--) {
    const full = (done[past[i]] ?? 0) >= n;
    if (full) streak++;
    else if (past[i] !== today) break;
  }
  const todayCount = done[today] ?? 0;
  const rate = past.length ? Math.round((perfect / past.length) * 100) : 0;

  return (
    <Card style={{ gap: space(3) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Eyebrow color={colors.latte}>Your daily goals</Eyebrow>
        <Text style={small}>{`Day ${Math.min(past.length, days.length)} of ${days.length}`}</Text>
      </Row>
      <Row gap={5}>
        <Figure value={`${todayCount}/${n}`} label="today" />
        <Figure value={String(perfect)} label="perfect days" />
        <Figure value={String(streak)} label="day streak" />
        <Figure value={`${rate}%`} label="hit rate" />
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }} accessibilityLabel={`${perfect} perfect days out of ${past.length}`}>
        {days.map((d) => {
          const k = done[d] ?? 0;
          const future = d > today;
          return (
            <View
              key={d}
              style={{
                width: 13,
                height: 13,
                borderRadius: 3,
                backgroundColor: future ? 'transparent' : k >= n ? colors.latte : k > 0 ? 'rgba(232,224,210,0.35)' : colors.bgRaised,
                borderWidth: d === today ? 1 : future ? 1 : 0,
                borderColor: d === today ? colors.latte : colors.line,
              }}
            />
          );
        })}
      </View>
      <Text style={small}>■ all done · ▪ some done · □ still to come</Text>
    </Card>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View>
      <Text style={{ fontFamily: fonts.display, fontSize: 24, color: colors.cream }}>{value}</Text>
      <Text style={small}>{label}</Text>
    </View>
  );
}

const small = { fontFamily: fonts.body, fontSize: 11, color: colors.textMuted } as const;
