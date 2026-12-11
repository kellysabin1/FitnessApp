import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useStore } from '../store';
import { colors, fonts } from '../theme';
import { tap } from './ui';

/** Bone avatar with your initial, top right of every main screen. Opens your profile. */
export function ProfileAvatar() {
  const name = useStore((s) => s.profile.name);
  const initial = (name || '').trim().charAt(0).toUpperCase() || '·';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profile and settings"
      hitSlop={8}
      onPress={() => {
        tap();
        router.push('/you');
      }}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.latte,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.onBone }}>{initial}</Text>
    </Pressable>
  );
}

/** The top line of a main screen: its eyebrow on the left, your avatar on the right. */
export function TopBar({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
      <View style={{ flex: 1 }}>{children}</View>
      <ProfileAvatar />
    </View>
  );
}
