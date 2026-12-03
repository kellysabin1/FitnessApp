// Coach safety (trust review, Dec 2026): a plain "not medical advice" line wherever the coach gives advice,
// and a card that shows what the coach knows about your body and kit, so you can check it before you ask.
import { router } from 'expo-router';
import { type StyleProp, Text, View, type ViewStyle } from 'react-native';
import { useStore } from '../store';
import { colors, fonts, space } from '../theme';
import { Body, Card, Eyebrow, Icon, Row } from './ui';

export const COACH_DISCLAIMER =
  'General fitness guidance, not medical advice. The coach can be wrong. Stop if something hurts, and check with a doctor about injuries, pregnancy or health conditions.';

export function CoachDisclaimer({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Row gap={2} style={[{ alignItems: 'flex-start' }, style]}>
      <Icon name="medkit-outline" size={14} color={colors.textMuted} />
      <Body muted style={{ fontSize: 12, flex: 1 }}>
        {COACH_DISCLAIMER}
      </Body>
    </Row>
  );
}

/** "Your coach knows…": equipment, injuries and saved notes, with a way to fix them. */
export function CoachKnows() {
  const equipment = useStore((s) => s.profile.equipment.trim());
  const notes = useStore((s) => s.profile.notes.trim());
  const memory = useStore((s) => s.profile.coachMemory?.length ?? 0);
  return (
    <Card style={{ gap: space(2) }} onPress={() => router.push('/you')}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Eyebrow color={colors.latte}>What your coach knows</Eyebrow>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.latte }}>Edit</Text>
      </Row>
      <View style={{ gap: space(1) }}>
        <Line label="Equipment" value={equipment || 'Not set — the coach will ask'} />
        <Line label="Injuries & limits" value={notes || 'None noted — add any so it plans around them'} />
        {memory ? <Line label="Saved notes" value={`${memory} (preferences, schedule and more)`} /> : null}
      </View>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.textMuted }}>
      <Text style={{ fontFamily: fonts.bodyMedium, color: colors.cream }}>{label}: </Text>
      {value}
    </Text>
  );
}
