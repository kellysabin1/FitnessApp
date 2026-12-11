// Coach memory (REP-29): short facts the person asked the coach to remember — preferences, injuries,
// equipment, schedule, likes and dislikes. Saved with the profile (owner-only in the account) and sent
// with every coach request. Nothing is saved without the person tapping Save.

export interface CoachMemory {
  id: string;
  text: string;
  /** when it was saved or last edited (ISO) */
  at: string;
  /** where it came from: saved from a coach chat, or typed in on the memory screen */
  source?: 'chat' | 'you';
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
  source?: CoachMemory['source'],
): { list: CoachMemory[]; error?: string } {
  const t = cleanMemory(text);
  if (!t) return { list: [...list], error: 'Write something for your coach to remember.' };
  if (list.some((m) => same(m.text, t))) return { list: [...list], error: 'Your coach already remembers that.' };
  if (list.length >= MAX_MEMORIES) {
    return { list: [...list], error: `Your coach can remember up to ${MAX_MEMORIES} things. Delete one to add another.` };
  }
  return { list: [...list, { id, text: t, at, ...(source ? { source } : {}) }] };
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

export type MemoryGroup = 'Body' | 'Schedule' | 'Equipment' | 'Likes & dislikes' | 'Other';
export const MEMORY_GROUPS: MemoryGroup[] = ['Body', 'Schedule', 'Equipment', 'Likes & dislikes', 'Other'];

const GROUP_WORDS: [MemoryGroup, RegExp][] = [
  [
    'Body',
    /\b(knee|knees|back|shoulder|hip|hips|ankle|wrist|neck|injur\w*|pain|hurts?|sore|surgery|pregnan\w*|postpartum|period|cycle|sensitive|joint|asthma|condition)\b/i,
  ],
  [
    'Schedule',
    /\b(morning|mornings|evening|evenings|night|weekday|weekdays|weekend|weekends|minutes?|mins?|hours?|days? a week|schedule|time|busy|travel\w*|work(s)? (late|shifts?))\b/i,
  ],
  ['Equipment', /\b(gym|dumbbells?|barbell|bench|kettlebells?|bands?|machine|cable|rack|equipment|home)\b/i],
  ['Likes & dislikes', /\b(like|likes|love|loves|hate|hates|dislike\w*|enjoy\w*|prefer\w*|favou?rite|no |don.?t|can.?t stand)\b/i],
];

/** Sort a memory into a group by what it talks about (no extra data stored). */
export function memoryGroup(text: string): MemoryGroup {
  for (const [g, re] of GROUP_WORDS) if (re.test(text)) return g;
  return 'Other';
}
