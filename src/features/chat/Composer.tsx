import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Message } from '@/features/events/projection';
import { useTheme } from '@/shared/theme';
import { IconButton } from '@/shared/ui';
import { summary } from './MessageBubble';

const MAX_LENGTH = 4000;

type Props = {
  accent: string;
  partnerName: string;
  replyTo?: Message;
  onCancelReply: () => void;
  /** The message being edited; its text fills the field. Remount with a new key when it changes. */
  editing?: Message;
  onCancelEdit?: () => void;
  onSend: (text: string) => void;
  /** Buttons shown when the text field is empty (attach, record). */
  actions?: ReactNode;
  /** Hides the text field while a voice message is being recorded. */
  recording?: boolean;
  onTyping?: (on: boolean) => void;
};

export function Composer({ accent, partnerName, replyTo, onCancelReply, editing, onCancelEdit, onSend, actions, recording, onTyping }: Props) {
  const t = useTheme();
  const [text, setText] = useState(editing?.text ?? '');
  const canSend = text.trim().length > 0;

  function send() {
    if (!canSend) return;
    onSend(text);
    setText('');
    onTyping?.(false);
  }

  return (
    <View style={[styles.wrap, { borderTopColor: t.line, backgroundColor: t.bg }]}>
      {editing && (
        <View style={[styles.reply, { borderLeftColor: accent, backgroundColor: t.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.replyName, { color: accent }]}>Editing message</Text>
            <Text style={{ color: t.mut }} numberOfLines={1}>
              {editing.text}
            </Text>
          </View>
          <Pressable onPress={onCancelEdit} accessibilityRole="button" accessibilityLabel="Cancel editing" hitSlop={8}>
            <Ionicons name="close" size={20} color={t.mut} />
          </Pressable>
        </View>
      )}
      {replyTo && !editing && (
        <View style={[styles.reply, { borderLeftColor: accent, backgroundColor: t.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.replyName, { color: accent }]}>Replying to {replyTo.mine ? 'yourself' : partnerName}</Text>
            <Text style={{ color: t.mut }} numberOfLines={1}>
              {summary(replyTo)}
            </Text>
          </View>
          <Pressable onPress={onCancelReply} accessibilityRole="button" accessibilityLabel="Cancel reply" hitSlop={8}>
            <Ionicons name="close" size={20} color={t.mut} />
          </Pressable>
        </View>
      )}
      <View style={styles.row}>
        <TextInput
          value={text}
          editable={!recording}
          onChangeText={(value) => {
            setText(value);
            onTyping?.(value.length > 0);
          }}
          placeholder="Message"
          placeholderTextColor={t.mut}
          multiline
          maxLength={MAX_LENGTH}
          style={[styles.input, { color: t.ink, backgroundColor: t.card }, recording && styles.hidden]}
          accessibilityLabel="Message"
          onKeyPress={(e) => {
            const native = e.nativeEvent as { key: string; shiftKey?: boolean };
            if (native.key === 'Enter' && !native.shiftKey) {
              e.preventDefault?.();
              send();
            }
          }}
        />
        {canSend || editing ? <IconButton name={editing ? 'checkmark' : 'send'} label={editing ? 'Save' : 'Send'} onPress={send} color={accent} /> : actions}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8, paddingVertical: 6, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  input: { flex: 1, minHeight: 42, maxHeight: 140, borderRadius: 21, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, fontSize: 16 },
  reply: { flexDirection: 'row', alignItems: 'center', gap: 8, borderLeftWidth: 3, borderRadius: 8, padding: 8 },
  replyName: { fontSize: 13, fontWeight: '700' },
  hidden: { display: 'none' },
});
