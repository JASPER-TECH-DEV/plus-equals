import { memo, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Message } from '@/features/events/projection';
import { useTheme } from '@/shared/theme';
import { formatClock } from '@/shared/time';
import { Delivery, MessageStatus } from './MessageStatus';

type Props = {
  message: Message;
  accent: string;
  delivery: Delivery;
  quoted?: Message;
  partnerName: string;
  media?: ReactNode;
  onLongPress: (message: Message) => void;
};

export const MessageBubble = memo(function MessageBubble({ message, accent, delivery, quoted, partnerName, media, onLongPress }: Props) {
  const t = useTheme();
  const mine = message.mine;
  const fg = mine ? '#fff' : t.ink;
  const sub = mine ? 'rgba(255,255,255,0.75)' : t.mut;

  return (
    <View style={[styles.row, mine ? styles.right : styles.left]}>
      <Pressable
        onLongPress={() => !message.deleted && onLongPress(message)}
        delayLongPress={350}
        accessibilityHint={message.deleted ? undefined : 'Long press for options'}
        style={[styles.bubble, { backgroundColor: mine ? accent : t.bubbleIn }, mine ? styles.mine : styles.theirs]}
      >
        {quoted && (
          <View style={[styles.quote, { borderLeftColor: mine ? '#fff' : accent }]}>
            <Text style={[styles.quoteName, { color: fg }]}>{quoted.mine ? 'You' : partnerName}</Text>
            <Text style={[styles.quoteText, { color: sub }]} numberOfLines={2}>
              {summary(quoted)}
            </Text>
          </View>
        )}
        {message.deleted ? (
          <Text style={[styles.deleted, { color: sub }]}>Message deleted</Text>
        ) : (
          <>
            {media}
            {!!message.text && <Text style={[styles.text, { color: fg }]}>{message.text}</Text>}
          </>
        )}
        <View style={styles.meta}>
          {message.edited && !message.deleted && <Text style={[styles.time, { color: sub }]}>edited</Text>}
          <Text style={[styles.time, { color: sub }]}>{formatClock(message.at)}</Text>
          {mine && <MessageStatus delivery={delivery} color={sub} seenColor="#fff" />}
        </View>
      </Pressable>
      <Reactions message={message} />
    </View>
  );
});

function Reactions({ message }: { message: Message }) {
  const t = useTheme();
  const { mine, theirs } = message.reactions;
  if (message.deleted || (!mine && !theirs)) return null;
  const label = [theirs && `Partner reacted ${theirs}`, mine && `You reacted ${mine}`].filter(Boolean).join(', ');
  return (
    <View
      style={[styles.reactions, { backgroundColor: t.card, borderColor: t.bg }, message.mine ? styles.reactionsRight : styles.reactionsLeft]}
      accessibilityLabel={label}
    >
      <Text style={styles.reactionText}>{theirs === mine ? theirs : `${theirs ?? ''}${mine ?? ''}`}</Text>
      {!!theirs && theirs === mine && <Text style={[styles.reactionCount, { color: t.mut }]}>2</Text>}
    </View>
  );
}

export function summary(m: Message): string {
  if (m.deleted) return 'Message deleted';
  if (m.text) return m.text;
  if (m.kind === 'photo') return 'Photo';
  if (m.kind === 'voice') return 'Voice message';
  if (m.kind === 'file') return m.media?.name ?? 'File';
  return '';
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 12, marginVertical: 2 },
  right: { alignItems: 'flex-end' },
  left: { alignItems: 'flex-start' },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, gap: 4 },
  mine: { borderBottomRightRadius: 6 },
  theirs: { borderBottomLeftRadius: 6 },
  text: { fontSize: 16, lineHeight: 22 },
  deleted: { fontSize: 15, fontStyle: 'italic' },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4 },
  time: { fontSize: 11 },
  reactions: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 12, borderWidth: 2, paddingHorizontal: 6, paddingVertical: 1, marginTop: -8 },
  reactionsRight: { marginRight: 8 },
  reactionsLeft: { marginLeft: 8 },
  reactionText: { fontSize: 14 },
  reactionCount: { fontSize: 12, fontWeight: '600' },
  quote: { borderLeftWidth: 3, paddingLeft: 8, paddingVertical: 2, marginBottom: 2 },
  quoteName: { fontSize: 13, fontWeight: '700' },
  quoteText: { fontSize: 13 },
});
