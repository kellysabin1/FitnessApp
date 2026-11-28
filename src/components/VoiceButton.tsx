import { Pressable, Text, View } from 'react-native';
import { useDictation } from '../voice';
import { colors, fonts, space } from '../theme';
import Ionicons from '@expo/vector-icons/Ionicons';

/** The mic itself (no logic). */
export function MicButton({
  listening,
  onPress,
  label,
  size = 18,
}: {
  listening: boolean;
  onPress: () => void;
  label?: string;
  size?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={listening ? 'Stop dictating' : `Dictate${label ? ` ${label}` : ''}`}
      accessibilityState={{ selected: listening }}
      style={{
        width: size + 16,
        height: size + 16,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: listening ? colors.burgundy : 'transparent',
      }}
    >
      <Ionicons name={listening ? 'mic' : 'mic-outline'} size={size} color={listening ? colors.cream : colors.textMuted} />
    </Pressable>
  );
}

/** Live "listening…" line under a field: words as they're heard, or a problem. */
export function VoiceStatus({ listening, interim, error }: { listening: boolean; interim: string; error: string | null }) {
  if (!listening && !error) return null;
  return (
    <View style={{ paddingHorizontal: space(1) }}>
      <Text
        style={{ fontFamily: fonts.body, fontSize: 12, color: error ? colors.sand : colors.textMuted }}
        accessibilityLiveRegion="polite"
      >
        {error ?? (interim ? `“${interim}”` : 'Listening…')}
      </Text>
    </View>
  );
}

/** Mic + status for a field that isn't a <Field>: dictated words are appended via `onText`. Hidden where unsupported. */
export function Dictate({ onText, label, size }: { onText: (spoken: string) => void; label?: string; size?: number }) {
  const d = useDictation(onText);
  if (!d.supported) return null;
  return <MicButton listening={d.listening} onPress={d.listening ? d.stop : d.start} label={label} size={size} />;
}

export { useDictation };
