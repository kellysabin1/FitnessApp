// Coach memory (REP-29): short facts the person asked the coach to remember — preferences, injuries,
// equipment, schedule, likes and dislikes. Saved with the profile (owner-only in the account) and sent
// with every coach request. Nothing is saved without the person tapping Save.

export interface CoachMemory {
  id: string;
  text: string;
  /** when it was saved or last edited (ISO) */
  at: string;
}

export const MAX_MEMORIES = 30;
export const MAX_MEMORY_LENGTH = 200;

/** Tidy a memory: one line, no extra spaces, capped length. */
export function cleanMemory(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_LENGTH);
}

const same = (a: string, b: string) => cleanMemory(a).toLowerCase() === cleanMemory(b).toLowerCase();

/** Add a memory. Returns the new list, or an error to show (empty, already saved, list full). */
export function addMemory(
  list: readonly CoachMemory[],
  text: string,
  id: string,
  at = new Date().toISOString(),
): { list: CoachMemory[]; error?: string } {
  const t = cleanMemory(text);
  if (!t) return { list: [...list], error: 'Write something for your coach to remember.' };
  if (list.some((m) => same(m.text, t))) return { list: [...list], error: 'Your coach already remembers that.' };
  if (list.length >= MAX_MEMORIES) {
    return { list: [...list], error: `Your coach can remember up to ${MAX_MEMORIES} things. Delete one to add another.` };
  }
  return { list: [...list, { id, text: t, at }] };
}

export function editMemory(list: readonly CoachMemory[], id: string, text: string, at = new Date().toISOString()) {
  const t = cleanMemory(text);
  if (!t) return { list: [...list], error: 'Write something, or delete it instead.' };
  if (list.some((m) => m.id !== id && same(m.text, t))) return { list: [...list], error: 'Your coach already remembers that.' };
  return { list: list.map((m) => (m.id === id ? { ...m, text: t, at } : m)) };
}

export const deleteMemory = (list: readonly CoachMemory[], id: string) => list.filter((m) => m.id !== id);

/** Coach suggestions that aren't saved yet (drops blanks and duplicates). */
export function newSuggestions(suggested: readonly string[] | undefined, list: readonly CoachMemory[]): string[] {
  const out: string[] = [];
  for (const s of suggested ?? []) {
    const t = cleanMemory(s);
    if (t && !list.some((m) => same(m.text, t)) && !out.some((o) => same(o, t))) out.push(t);
  }
  return out.slice(0, 3);
}

/** The block of the coach's context that lists what it must remember. */
export function memoryForCoach(list: readonly CoachMemory[] | undefined): string {
  if (!list?.length) return '';
  return ['## Coach memory (the client asked you to remember these; always follow them)', ...list.map((m) => `- ${m.text}`)].join('\n');
}
