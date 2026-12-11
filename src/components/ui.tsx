import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, gradients, radius, space } from '../theme';
import { appendDictation, useDictation } from '../voice';
import { MicButton, VoiceStatus } from './VoiceButton';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Text colours for the surface underneath: light ink on espresso, espresso ink on bone cards. */
const InkContext = React.createContext(false);
export const ink = {
  dark: { text: colors.text, muted: colors.textMuted, faint: colors.textFaint, accent: colors.latte },
  bone: { text: colors.onBone, muted: colors.onBoneMuted, faint: colors.onBoneMuted, accent: colors.onBone },
};
/** Colours to use for text and icons drawn inside the nearest card. */
/** True when drawn inside a bone card. */
export const useOnBone = () => React.useContext(InkContext);
export const useInk = () => (React.useContext(InkContext) ? ink.bone : ink.dark);
const LIGHT: Record<string, string> = {
  [colors.latte]: colors.onBone,
  [colors.text]: colors.onBone,
  [colors.textMuted]: colors.onBoneMuted,
  [colors.textFaint]: colors.onBoneMuted,
  [colors.sand]: colors.onBoneMuted,
};
/** On a bone card, swaps light theme colours for their espresso equivalents. */
const useInkify = () => {
  const onBone = React.useContext(InkContext);
  return (c: string) => (onBone ? (LIGHT[c] ?? c) : c);
};
export const Icon = ({ name, size = 20, color = colors.text }: { name: IconName; size?: number; color?: string }) => (
  <Ionicons name={name} size={size} color={useInkify()(color)} />
);

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

// ---------- Layout ----------
export function Screen({
  children,
  scroll = true,
  padTop = true,
  contentStyle,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padTop?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: padTop ? insets.top + space(4) : space(4), paddingBottom: insets.bottom + space(28) };
  return (
    <LinearGradient colors={gradients.screen} style={{ flex: 1 }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, pad, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, pad, { flex: 1 }, contentStyle]}>{children}</View>
      )}
    </LinearGradient>
  );
}

export const Row = ({ children, style, gap = 3 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(gap) }, style]}>{children}</View>
);

// ---------- Type ----------
export const Eyebrow = ({ children, color, style }: { children: React.ReactNode; color?: string; style?: StyleProp<TextStyle> }) => {
  const c = useInk();
  const fix = useInkify();
  return <Text style={[styles.eyebrow, { color: color ? fix(color) : c.accent }, style]}>{children}</Text>;
};
export const Display = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text style={[styles.display, { color: useInk().text }, style]}>{children}</Text>
);
export const H2 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text style={[styles.h2, { color: useInk().text }, style]}>{children}</Text>
);
export const Body = ({
  children,
  muted,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) => {
  const c = useInk();
  return (
    <Text numberOfLines={numberOfLines} style={[styles.body, { color: muted ? c.muted : c.text }, style]}>
      {children}
    </Text>
  );
};
export const Italic = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => (
  <Text style={[{ fontFamily: fonts.displayItalic, color: useInk().accent }, style]}>{children}</Text>
);

// ---------- Surfaces ----------
// Plain espresso cards. Each main screen gets one bone card (espresso ink); challenges are burgundy.
export type Tone = 'default' | 'bone' | 'burgundy';

export function Card({
  children,
  tone = 'default',
  style,
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  let inner: React.ReactNode;
  if (tone === 'bone') {
    inner = (
      <LinearGradient colors={gradients.bone} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.bone, style]}>
        <InkContext.Provider value>{children}</InkContext.Provider>
      </LinearGradient>
    );
  } else {
    inner = (
      <View style={[styles.card, tone === 'burgundy' && styles.burgundy, style]}>
        <InkContext.Provider value={false}>{children}</InkContext.Provider>
      </View>
    );
  }
  if (!onPress) return inner;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ flexDirection: 'column', opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}
    >
      {inner}
    </Pressable>
  );
}

/** The thin latte line-heart brand mark. */
export const Heart = ({ size = 18, color = colors.latte }: { size?: number; color?: string }) => (
  <Ionicons name="heart-outline" size={size} color={color} />
);

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space(7), marginBottom: space(3) }}>
      <H2>{title}</H2>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={action}>
          <Text style={styles.link}>{action}</Text>
        </Pressable>
      ) : null}
    </Row>
  );
}

// ---------- Controls ----------
export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  /** accent = raspberry (burgundy #633A38) pill for the main action on workout screens */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const onBone = React.useContext(InkContext);
  const fg =
    variant === 'primary'
      ? onBone
        ? colors.cream
        : colors.bg
      : variant === 'danger'
        ? colors.danger
        : variant === 'accent'
          ? colors.cream
          : onBone
            ? colors.onBone
            : colors.text;
  const content = (
    <Row gap={2} style={{ justifyContent: 'center' }}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }, small && { fontSize: 13 }]}>{title}</Text>
    </Row>
  );
  const base = [styles.btn, small && styles.btnSmall, (disabled || loading) && { opacity: 0.5 }];
  return (
    <Pressable
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }, style]}
    >
      {variant === 'primary' && onBone ? (
        <View style={[...base, { backgroundColor: colors.card }]}>{content}</View>
      ) : variant === 'primary' ? (
        <LinearGradient colors={gradients.latte} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={base}>
          {content}
        </LinearGradient>
      ) : (
        <View
          style={[
            ...base,
            variant === 'secondary' &&
              (onBone
                ? { borderWidth: 1.5, borderColor: 'rgba(43,33,28,0.3)' }
                : { backgroundColor: colors.cardSoft, borderWidth: 1, borderColor: colors.line }),
            variant === 'ghost' && { backgroundColor: 'transparent' },
            variant === 'danger' && { borderWidth: 1, borderColor: 'rgba(196,106,94,0.4)' },
            variant === 'accent' && { backgroundColor: colors.burgundy },
          ]}
        >
          {content}
        </View>
      )}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress?.();
      }}
      accessibilityState={{ selected: !!active }}
      style={[styles.chip, active && { backgroundColor: colors.latte, borderColor: colors.latte }]}
    >
      <Row gap={1.5}>
        {icon ? <Icon name={icon} size={14} color={active ? colors.onBone : colors.textMuted} /> : null}
        <Text style={[styles.chipText, active && { color: colors.onBone, fontFamily: fonts.bodyBold }]}>{label}</Text>
      </Row>
    </Pressable>
  );
}

const NO_VOICE = new Set(['email', 'username', 'password', 'new-password', 'current-password', 'one-time-code', 'tel']);

/**
 * Labeled text input. Word fields get a mic for voice-to-text (where the browser supports it); number,
 * password, email and username fields don't. Pass `voice={false}` to turn it off.
 */
export function Field({
  label,
  suffix,
  style,
  voice,
  ...props
}: TextInputProps & { label?: string; suffix?: string; style?: StyleProp<ViewStyle>; voice?: boolean }) {
  const wordsField =
    !props.secureTextEntry &&
    props.editable !== false &&
    (!props.keyboardType || props.keyboardType === 'default') &&
    !NO_VOICE.has(String(props.autoComplete ?? ''));
  const dictation = useDictation((spoken) => props.onChangeText?.(appendDictation(String(props.value ?? ''), spoken)));
  const mic = (voice ?? wordsField) && dictation.supported && !!props.onChangeText;
  return (
    <View style={[{ gap: space(1.5) }, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.inputWrap}>
        <TextInput
          accessibilityLabel={label ?? props.placeholder}
          placeholderTextColor={colors.textFaint}
          style={[styles.input, props.multiline && styles.inputMultiline]}
          {...props}
        />
        {suffix ? <Text style={styles.suffix}>{suffix}</Text> : null}
        {mic ? (
          <MicButton
            listening={dictation.listening}
            onPress={dictation.listening ? dictation.stop : dictation.start}
            label={label ?? props.placeholder}
          />
        ) : null}
      </View>
      {mic ? <VoiceStatus listening={dictation.listening} interim={dictation.interim} error={dictation.error} /> : null}
    </View>
  );
}

export function Stat({
  label,
  value,
  unit,
  icon,
  onInfo,
  infoOpen,
}: {
  label: string;
  value: string;
  unit?: string;
  icon?: IconName;
  /** Shows a small info button next to the label; the caller shows the explanation. */
  onInfo?: () => void;
  infoOpen?: boolean;
}) {
  const c = useInk();
  return (
    <View style={{ flex: 1, gap: space(1) }}>
      <Row gap={1.5}>
        {icon ? <Icon name={icon} size={13} color={c.muted} /> : null}
        <Text style={[styles.label, { color: c.muted }]}>{label}</Text>
        {onInfo ? (
          <Pressable
            onPress={() => {
              tap();
              onInfo();
            }}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={`What is ${label}?`}
            accessibilityState={{ expanded: !!infoOpen }}
          >
            <Icon name={infoOpen ? 'information-circle' : 'information-circle-outline'} size={15} color={c.muted} />
          </Pressable>
        ) : null}
      </Row>
      <Text style={[styles.statValue, { color: c.text }]}>
        {value}
        {unit ? <Text style={[styles.statUnit, { color: c.muted }]}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space(8), gap: space(2) }}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={22} color={colors.latte} />
      </View>
      <H2 style={{ textAlign: 'center' }}>{title}</H2>
      <Body muted style={{ textAlign: 'center', maxWidth: 280 }}>
        {text}
      </Body>
      {children ? <View style={{ marginTop: space(3), alignSelf: 'stretch' }}>{children}</View> : null}
    </Card>
  );
}

export const Divider = () => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: space(3) }} />;

const styles = StyleSheet.create({
  content: { paddingHorizontal: space(5) },
  eyebrow: { fontFamily: fonts.display, fontSize: 13, letterSpacing: 3.6, textTransform: 'uppercase' },
  display: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: colors.cream, letterSpacing: -0.5 },
  h2: { fontFamily: fonts.display, fontSize: 24, color: colors.cream },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.text },
  link: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte },
  bone: { borderColor: 'transparent' },
  burgundy: { backgroundColor: colors.burgundyDeep, borderColor: 'rgba(232,214,194,0.12)' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space(5),
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  btn: { height: 54, borderRadius: radius.pill, paddingHorizontal: space(6), justifyContent: 'center' },
  btnSmall: { height: 38, paddingHorizontal: space(4) },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 15, letterSpacing: 0.3 },
  chip: {
    paddingHorizontal: space(3.5),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bgRaised,
  },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textMuted },
  label: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.textMuted, letterSpacing: 0.4 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgRaised,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: space(4),
  },
  input: { flex: 1, minWidth: 0, height: 50, color: colors.cream, fontFamily: fonts.body, fontSize: 16, outlineStyle: 'none' as never },
  inputMultiline: { height: undefined, minHeight: 88, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
  suffix: { fontFamily: fonts.body, color: colors.textMuted, marginLeft: space(2) },
  statValue: { fontFamily: fonts.display, fontSize: 30, color: colors.cream },
  statUnit: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.cocoaDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space(1),
  },
});
