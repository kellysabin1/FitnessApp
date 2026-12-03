// What your coach remembers about you (REP-29): view, add, edit and delete.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, Empty, Field, Icon, Row, Screen } from '@/src/components/ui';
import { MAX_MEMORIES, MAX_MEMORY_LENGTH } from '@/src/coachMemory';
import { changeMemory, forgetMemory, rememberThis } from '@/src/coachMemoryStore';
import { useStore } from '@/src/store';
import { colors, fonts, space } from '@/src/theme';

const EXAMPLES =
  'For example: “Bad left knee, no jumping”, “Home gym: dumbbells up to 50 lb and a bench”, “Mornings only, 45 minutes max”.';

export default function CoachMemoryScreen() {
  const memories = useStore((s) => s.profile.coachMemory ?? []);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const err = rememberThis(draft);
    setError(err ?? null);
    if (!err) setDraft('');
  };
  const saveEdit = () => {
    if (!editing) return;
    const err = changeMemory(editing.id, editing.text);
    setError(err ?? null);
    if (!err) setEditing(null);
  };

  return (
    <Screen padTop={false} contentStyle={{ gap: space(5) }}>
      <Body muted>
        Your coach follows these in every chat, weekly plan, split and target plan. It may offer to remember something you tell it; nothing
        is saved until you tap Save. They’re private to you and backed up with your account.
      </Body>

      {memories.length === 0 ? (
        <Empty icon="bookmark-outline" title="Nothing saved yet" text={EXAMPLES} />
      ) : (
        <View style={{ gap: space(3) }}>
          {memories.map((m) =>
            editing?.id === m.id ? (
              <Card key={m.id} style={{ gap: space(3) }}>
                <Field
                  label="Edit"
                  value={editing.text}
                  onChangeText={(text) => setEditing({ id: m.id, text })}
                  maxLength={MAX_MEMORY_LENGTH}
                  autoFocus
                  onSubmitEditing={saveEdit}
                />
                <Row gap={2}>
                  <Button small title="Save" onPress={saveEdit} />
                  <Button small variant="ghost" title="Cancel" onPress={() => setEditing(null)} />
                </Row>
              </Card>
            ) : (
              <Card key={m.id}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.text }}>{m.text}</Text>
                  <Row gap={4}>
                    <Pressable
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit: ${m.text}`}
                      onPress={() => {
                        setError(null);
                        setEditing({ id: m.id, text: m.text });
                      }}
                    >
                      <Icon name="create-outline" size={18} color={colors.textMuted} />
                    </Pressable>
                    <Pressable
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete: ${m.text}`}
                      onPress={() => forgetMemory(m.id)}
                    >
                      <Icon name="trash-outline" size={18} color={colors.textMuted} />
                    </Pressable>
                  </Row>
                </Row>
              </Card>
            ),
          )}
        </View>
      )}

      {memories.length < MAX_MEMORIES ? (
        <Card style={{ gap: space(3) }}>
          <Field
            label="Add something for your coach to remember"
            placeholder="e.g. I don’t like burpees"
            value={draft}
            onChangeText={setDraft}
            maxLength={MAX_MEMORY_LENGTH}
            onSubmitEditing={add}
          />
          <Button title="Remember this" icon="bookmark-outline" disabled={!draft.trim()} onPress={add} />
        </Card>
      ) : (
        <Body muted>Your coach can remember up to {MAX_MEMORIES} things. Delete one to add another.</Body>
      )}

      {error ? <Body style={{ color: colors.sand, fontSize: 14 }}>{error}</Body> : null}
    </Screen>
  );
}
