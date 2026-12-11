import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useDictation } from '../voice';
import { applyLog, understand, type VoiceLogResult } from '../voiceLog';
import { colors, fonts, radius, space } from '../theme';
import { Icon, tap } from './ui';

/**
 * "Log a set by voice": say (or type) "I just did a set of squats, 5 reps at 60 lbs" and it goes straight
 * into the workout in progress — or starts one. `showOpen` offers a link to the workout after logging.
 */
export function VoiceLog({ showOpen = true }: { showOpen?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false);
  const [result, setResult] = useState<(VoiceLogResult & { heard: string }) | null>(null);
  const [problem, setProblem] = useState<{ heard: string; error: string } | null>(null);

  const handle = async (text: string) => {
    const heard = text.trim();
    if (!heard) return;
    setBusy(true);
    setProblem(null);
    setResult(null);
    const u = await understand(heard);
    setBusy(false);
    if ('error' in u) return setProblem({ heard, error: u.error });
    tap();
    const r = applyLog(u.parsed, u.exercise);
    setResult({ ...r, heard });
    setTyped('');
  };

  const d = useDictation((spoken) => void handle(spoken));

  return (
    <View style={{ gap: space(2) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        {d.supported ? (
          <Pressable
            onPress={d.listening ? d.stop : d.start}
            accessibilityRole="button"
            accessibilityLabel={d.listening ? 'Stop listening' : 'Log a set by voice'}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space(2),
              paddingVertical: space(3),
              paddingHorizontal: space(4),
              borderRadius: radius.pill,
              backgroundColor: d.listening ? colors.burgundy : colors.cardSoft,
              borderWidth: 1,
              borderColor: d.listening ? colors.burgundy : colors.line,
            }}
          >
            <Icon name={d.listening ? 'mic' : 'mic-outline'} size={18} color={colors.cream} />
            <Text style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream }} numberOfLines={1}>
              {d.listening ? (d.interim ? `“${d.interim}”` : 'Listening… say the exercise, reps and weight') : 'Log a set by voice'}
            </Text>
            {busy ? <ActivityIndicator color={colors.latte} /> : null}
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => setTyping((t) => !t)}
          accessibilityRole="button"
          accessibilityLabel="Type a set instead"
          hitSlop={8}
          style={{
            flex: d.supported ? undefined : 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space(2),
            padding: space(3),
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: colors.line,
          }}
        >
          <Icon name="create-outline" size={18} color={colors.textMuted} />
          {!d.supported ? (
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream }}>Log a set in words</Text>
          ) : null}
        </Pressable>
      </View>

      {typing ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder="e.g. squats, 5 reps at 60 lb"
              placeholderTextColor={colors.textFaint}
              accessibilityLabel="Describe the set"
              onSubmitEditing={() => handle(typed)}
              returnKeyType="done"
              autoFocus
              style={{
                flex: 1,
                fontFamily: fonts.body,
                fontSize: 15,
                color: colors.cream,
                backgroundColor: colors.bgRaised,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.line,
                paddingHorizontal: space(3),
                paddingVertical: space(3),
              }}
            />
            <Pressable
              onPress={() => handle(typed)}
              disabled={!typed.trim() || busy}
              accessibilityRole="button"
              accessibilityLabel="Log it"
              style={{
                padding: space(3),
                borderRadius: radius.pill,
                backgroundColor: colors.latte,
                opacity: !typed.trim() || busy ? 0.4 : 1,
              }}
            >
              <Icon name="arrow-up" size={18} color={colors.bg} />
            </Pressable>
          </View>
        </>
      ) : null}

      {d.error ? <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.sand }}>{d.error}</Text> : null}
      {problem ? (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.sand }} accessibilityLiveRegion="polite">
          Heard “{problem.heard}”. {problem.error}
        </Text>
      ) : null}
      {result ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space(3),
            padding: space(3),
            borderRadius: radius.md,
            backgroundColor: 'rgba(232,224,210,0.13)',
          }}
        >
          <Icon name="checkmark-circle" size={18} color={colors.latte} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.cream }}>
              {result.startedWorkout ? 'Started a workout · ' : 'Added · '}
              {result.summary}
            </Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.textMuted }}>Heard “{result.heard}”</Text>
          </View>
          {showOpen ? (
            <Pressable
              onPress={() => router.push(`/workout/${result.workoutId}`)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Open workout"
            >
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.cream }}>Open</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              result.undo();
              setResult(null);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Undo"
          >
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte }}>Undo</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
