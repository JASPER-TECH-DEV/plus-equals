import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Message } from '@/features/events/projection';
import { useTheme } from '@/shared/theme';
import { ActionSheet, SheetAction } from '@/shared/ui';

export const REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🙏'];

type Props = {
  message: Message | null;
  onClose: () => void;
  onReply: (m: Message) => void;
  onReact: (m: Message, emoji: string | null) => void;
  onEdit: (m: Message) => void;
  onCopy?: (m: Message) => void;
  onDelete: (m: Message) => void;
};

export function MessageActions({ message, onClose, onReply, onReact, onEdit, onCopy, onDelete }: Props) {
  const t = useTheme();
  const actions: SheetAction[] = [];
  if (message) {
    actions.push({ label: 'Reply', run: () => onReply(message) });
    if (message.mine && message.text !== undefined && !message.media) actions.push({ label: 'Edit', run: () => onEdit(message) });
    if (message.text && onCopy) actions.push({ label: 'Copy text', run: () => onCopy(message) });
    if (message.mine) actions.push({ label: 'Delete for both', run: () => onDelete(message), danger: true });
  }

  const current = message?.reactions.mine;
  const header = message && (
    <View style={[styles.reactions, { borderBottomColor: t.line }]}>
      {REACTIONS.map((emoji) => (
        <Pressable
          key={emoji}
          accessibilityRole="button"
          accessibilityLabel={`React ${emoji}`}
          accessibilityState={{ selected: current === emoji }}
          onPress={() => {
            onClose();
            onReact(message, current === emoji ? null : emoji);
          }}
          style={[styles.emoji, current === emoji && { backgroundColor: t.card }]}
        >
          <Text style={styles.emojiText}>{emoji}</Text>
        </Pressable>
      ))}
    </View>
  );

  return <ActionSheet visible={!!message} actions={actions} onClose={onClose} header={header} />;
}

const styles = StyleSheet.create({
  reactions: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  emoji: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 26 },
});
