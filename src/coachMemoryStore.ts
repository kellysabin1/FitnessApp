// Save / edit / delete coach memories on the profile (synced to the account like the rest of the profile).
import { addMemory, deleteMemory, editMemory } from './coachMemory';
import { uid, useStore } from './store';

const current = () => useStore.getState().profile.coachMemory ?? [];
const save = (list: ReturnType<typeof current>) => useStore.getState().updateProfile({ coachMemory: list });

/** Returns an error message to show, or undefined when saved. */
export function rememberThis(text: string): string | undefined {
  const r = addMemory(current(), text, uid());
  if (!r.error) save(r.list);
  return r.error;
}

export function changeMemory(id: string, text: string): string | undefined {
  const r = editMemory(current(), id, text);
  if (!r.error) save(r.list);
  return r.error;
}

export const forgetMemory = (id: string) => save(deleteMemory(current(), id));
