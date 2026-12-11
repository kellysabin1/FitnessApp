// What your coach remembers about you (REP-29): add at the top, notes grouped by subject with where each came from.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Body, Button, Card, Field, Icon, Row, Screen } from '@/src/components/ui';
import { type CoachMemory, MAX_MEMORIES, MAX_MEMORY_LENGTH, MEMORY_GROUPS, type MemoryGroup, memoryGroup } from '@/src/coachMemory';
import { changeMemory, forgetMemory, rememberThis } from '@/src/coachMemoryStore';
import { useStore } from '@/src/store';
import { colors, fonts, radius, space } from '@/src/theme';

type Note = { key: string; text: string; sub: string; memory?: CoachMemory };

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function CoachMemoryScreen() {
  const memories = useStore((s) => s.profile.coachMemory ?? []);
  const injuries = useStore((s) => (s.profile.notes ?? '').trim());
  const equipment = useStore((s) => (s.profile.equipment ?? '').trim());
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const err = rememberThis(draft, 'you');
    setError(err ?? null);
    if (!err) setDraft('');
  };
  const saveEdit = () => {
    if (!editing) return;
    const err = changeMemory(editing.id, editing.text);
    setError(err ?? null);
    if (!err) {
      setEditing(null);
      setOpen(null);
    }
  };

  // Set-up answers the coach also plans around, shown alongside saved notes.
  const groups = new Map<MemoryGroup, Note[]>(MEMORY_GROUPS.map((g) => [g, []]));
  if (injuries) groups.get('Body')!.push({ key: 'setup-notes', text: injuries, sub: 'From your set-up' });
  if (equipment) groups.get('Equipment')!.push({ key: 'setup-equipment', text: equipment, sub: 'From your set-up' });
  for (const m of memories) {
    const from = m.source === 'chat' ? 'Saved from chat' : m.source === 'you' ? 'Added by you' : 'Saved';
    groups.get(memoryGroup(m.text))!.push({ key: m.id, text: m.text, sub: `${from} · ${day(m.at)}`, memory: m });
  }
  const full = memories.length >= MAX_MEMORIES;

  return (
    <Screen padTop={false} contentStyle={{ gap: space(5) }}>
      <Card tone="bone" style={{ gap: space(3) }}>
        <Row gap={3} style={{ alignItems: 'flex-start' }}>
          <View style={{ marginTop: 3 }}>
            <Icon name="sparkles" size={14} color={colors.brass} />
          </View>
          <Text style={styles.boneTitle}>Your coach uses these in every plan and answer</Text>
        </Row>
        {full ? (
          <Body muted>Your coach can remember up to {MAX_MEMORIES} things. Delete one to add another.</Body>
        ) : (
          <View style={styles.addBox}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Tell your coach something…"
              placeholderTextColor={colors.onBoneMuted}
              accessibilityLabel="Tell your coach something"
              maxLength={MAX_MEMORY_LENGTH}
              onSubmitEditing={add}
              style={styles.addInput}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remember this"
              disabled={!draft.trim()}
              onPress={add}
              style={[styles.addSave, !draft.trim() && { opacity: 0.45 }]}
            >
              <Text style={styles.addSaveText}>Save</Text>
            </Pressable>
          </View>
        )}
      </Card>

      {error ? <Body style={{ color: colors.sand, fontSize: 14 }}>{error}</Body> : null}

      {[...groups.entries()]
        .filter(([, notes]) => notes.length)
        .map(([g, notes]) => (
          <View key={g} style={{ gap: space(2) }}>
            <Text style={styles.groupLabel}>{g}</Text>
            <Card style={{ paddingVertical: space(1) }}>
              {notes.map((n, i) => (
                <View key={n.key} style={[styles.row, i > 0 && styles.rowLine]}>
                  {editing && editing.id === n.memory?.id ? (
                    <View style={{ gap: space(3), paddingVertical: space(2) }}>
                      <Field
                        label="Edit"
                        value={editing.text}
                        onChangeText={(text) => setEditing({ id: editing.id, text })}
                        maxLength={MAX_MEMORY_LENGTH}
                        autoFocus
                        onSubmitEditing={saveEdit}
                      />
                      <Row gap={2}>
                        <Button small title="Save" onPress={saveEdit} />
                        <Button small variant="ghost" title="Cancel" onPress={() => setEditing(null)} />
                      </Row>
                    </View>
                  ) : (
                    <>
                      <Row style={{ alignItems: 'center' }}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.noteText}>{n.text}</Text>
                          <Text style={styles.noteSub}>{n.sub}</Text>
                        </View>
                        <Pressable
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel={`Options: ${n.text}`}
                          onPress={() => (n.memory ? setOpen(open === n.key ? null : n.key) : router.push('/you'))}
                        >
                          <Icon name="ellipsis-horizontal" size={18} color={colors.textMuted} />
                        </Pressable>
                      </Row>
                      {open === n.key && n.memory ? (
                        <Row gap={5} style={{ paddingTop: space(2) }}>
                          <Pressable
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit: ${n.text}`}
                            onPress={() => {
                              setError(null);
                              setEditing({ id: n.memory!.id, text: n.memory!.text });
                            }}
                          >
                            <Text style={styles.action}>Edit</Text>
                          </Pressable>
                          <Pressable
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete: ${n.text}`}
                            onPress={() => {
                              forgetMemory(n.memory!.id);
                              setOpen(null);
                            }}
                          >
                            <Text style={[styles.action, { color: colors.danger }]}>Delete</Text>
                          </Pressable>
                        </Row>
                      ) : null}
                    </>
                  )}
                </View>
              ))}
            </Card>
          </View>
        ))}

      {!memories.length && !injuries && !equipment ? (
        <Body muted style={{ fontSize: 14 }}>
          Nothing yet. Try “Bad left knee, no jumping” or “45 minutes max on weekdays”.
        </Body>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  boneTitle: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20, color: colors.onBone },
  addBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(111,95,77,0.35)',
    paddingLeft: space(4),
    padding: space(1.5),
  },
  addInput: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.onBone,
    paddingVertical: space(2),
    outlineStyle: 'none' as never,
  },
  addSave: { backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: space(4), paddingVertical: space(2) },
  addSaveText: { fontFamily: fonts.bodyBold, fontSize: 14, color: colors.cream },
  groupLabel: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.textMuted, marginLeft: space(1) },
  row: { paddingVertical: space(3) },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  noteText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.text },
  noteSub: { fontFamily: fonts.body, fontSize: 12, color: colors.textFaint },
  action: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.latte },
});
