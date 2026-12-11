import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Icon, Row, SectionHeader } from '../components/ui';
import { socialEnabled } from '../config';
import { todayKey, useStore } from '../store';
import { colors, fonts, radius, space } from '../theme';
import { type Challenge, myChallenges } from './api';
import { DailyTasks } from './DailyTasks';

const dayNumber = (from: string, to: string) => Math.round((+new Date(to + 'T12:00') - +new Date(from + 'T12:00')) / 86400000) + 1;

/** Today screen: a burgundy card for each running challenge, with today's goals to tick off. Hidden when you're in none. */
export function TodayTasks() {
  const signedIn = useStore((s) => !!s.account?.username);
  const [list, setList] = useState<Challenge[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!signedIn || !socialEnabled()) return;
      const day = todayKey();
      myChallenges()
        .then((cs) => setList(cs.filter((c) => c.starts_on <= day && day <= c.ends_on)))
        .catch(() => {});
    }, [signedIn]),
  );

  if (!list.length) return null;
  const day = todayKey();
  return (
    <>
      <SectionHeader title={list.length > 1 ? 'Your challenges' : 'Your challenge'} />
      <View style={{ gap: space(3) }}>
        {list.map((c) => {
          const total = dayNumber(c.starts_on, c.ends_on);
          const n = dayNumber(c.starts_on, day);
          return (
            <Card
              key={c.id}
              tone="burgundy"
              style={{ gap: space(3), padding: space(4) }}
              onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: c.id } })}
              accessibilityLabel={`${c.name}, day ${n} of ${total}`}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: fonts.bodyMedium,
                      fontSize: 11,
                      letterSpacing: 2,
                      color: colors.textMuted,
                      textTransform: 'uppercase',
                    }}
                  >
                    Day {n} of {total} · {total - n} to go
                  </Text>
                  <Text style={{ fontFamily: fonts.display, fontSize: 22, color: colors.cream, marginTop: 2 }}>{c.name}</Text>
                </View>
                <Icon name="chevron-forward" size={18} color={colors.textMuted} />
              </Row>
              <View style={{ height: 5, borderRadius: radius.pill, backgroundColor: 'rgba(232,224,210,0.15)' }}>
                <View
                  style={{
                    width: `${Math.round((n / total) * 100)}%`,
                    height: 5,
                    borderRadius: radius.pill,
                    backgroundColor: colors.latte,
                  }}
                />
              </View>
              {c.tasks?.length ? <DailyTasks c={c} compact /> : null}
            </Card>
          );
        })}
      </View>
    </>
  );
}
