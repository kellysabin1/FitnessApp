// Share a split with a 6-character code; friends copy it with the code.
// Only the split's name, workout titles/focus and each exercise's name + number of sets are shared —
// never weights, reps, rep targets or notes. The database rebuilds the shared copy from those fields
// alone (clean_shared_split in supabase/schema.sql), so nothing else can leak even from an old app.
import { Platform, Share } from 'react-native';
import { friendly, requireSb } from './social/supabase';
import { uid, useStore } from './store';
import type { Split, SplitWorkout } from './training';

export interface SharedSplit {
  name: string;
  workouts: { title: string; focus?: string | null; exercises: { name: string; sets?: number | null }[] }[];
}

export const normalizeCode = (code: string) =>
  code
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

/** The part of a split that's shared. */
export function shareable(split: Split): SharedSplit {
  return {
    name: split.name,
    workouts: split.workouts.map((w) => ({
      title: w.title,
      focus: w.focus ?? null,
      exercises: w.exercises.filter((e) => e.name.trim()).map((e) => ({ name: e.name, sets: e.sets ?? null })),
    })),
  };
}

/** Share (or refresh the shared copy of) a split. Returns its code, which stays the same. */
export async function shareSplit(split: Split): Promise<string> {
  const { data, error } = await requireSb().rpc('share_split', { p_split_id: split.id, p_split: shareable(split) });
  if (error) throw new Error(friendly(error));
  const code = String(data);
  if (split.shareCode !== code) useStore.getState().saveSplit({ ...split, shareCode: code });
  return code;
}

/** Turn the code off: friends can't copy it any more (copies already made stay theirs). */
export async function stopSharing(split: Split) {
  const acct = useStore.getState().account;
  if (!acct) throw new Error('Sign in first.');
  const { error } = await requireSb().from('shared_splits').delete().eq('owner', acct.userId).eq('split_id', split.id);
  if (error) throw new Error(friendly(error));
  const { shareCode: _drop, ...rest } = split;
  useStore.getState().saveSplit(rest);
}

/** Look up a friend's split by code. */
export async function lookupSharedSplit(code: string): Promise<{ split: SharedSplit; sharedBy: string } | null> {
  const k = normalizeCode(code);
  if (k.length !== 6) return null;
  const { data, error } = await requireSb().rpc('get_shared_split', { p_code: k });
  if (error) throw new Error(friendly(error));
  const row = (data as { split: SharedSplit; shared_by: string }[] | null)?.[0];
  return row ? { split: row.split, sharedBy: row.shared_by } : null;
}

/** Make my own copy: new ids, the exercises and set counts only. Your own last weights fill in when you start a workout. */
export function copySharedSplit(shared: SharedSplit, sharedBy: string): Split {
  const now = new Date().toISOString();
  const workouts: SplitWorkout[] = (shared.workouts ?? []).map((w) => ({
    id: uid(),
    title: w.title || 'Workout',
    focus: w.focus || undefined,
    exercises: (w.exercises ?? []).filter((e) => e.name).map((e) => ({ name: e.name, sets: e.sets ?? undefined })),
  }));
  return { id: uid(), name: shared.name || 'Shared split', source: 'shared', sharedBy, workouts, createdAt: now, updatedAt: now };
}

/** Copy (web) or open the share sheet (iPhone app) with the code. */
export async function sendCode(code: string, splitName: string): Promise<'copied' | 'shared'> {
  const message = `Copy my “${splitName}” split in rep.: open Train → New split → Use a friend’s code, and enter ${code}`;
  if (Platform.OS === 'web') {
    const nav =
      typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: { text: string }) => Promise<void> }) : undefined;
    if (nav?.share) {
      try {
        await nav.share({ text: message });
        return 'shared';
      } catch {
        // cancelled or unavailable — fall back to copying
      }
    }
    await nav?.clipboard?.writeText(code);
    return 'copied';
  }
  await Share.share({ message });
  return 'shared';
}
