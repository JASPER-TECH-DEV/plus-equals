import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import type { Message } from '@/features/events/projection';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { formatDay } from '@/shared/time';
import { Composer } from './Composer';
import { MessageActions } from './MessageActions';
import { MessageBubble } from './MessageBubble';
import { deliveryOf } from './MessageStatus';
import { useChat } from './useChat';

type Row = { type: 'message'; message: Message } | { type: 'day'; key: string; label: string };

function buildRows(messages: Message[]): Row[] {
  const rows: Row[] = [];
  let lastDay = '';
  for (const m of messages) {
    const day = formatDay(m.at);
    if (day !== lastDay) {
      rows.push({ type: 'day', key: `day-${m.id}`, label: day });
      lastDay = day;
    }
    rows.push({ type: 'message', message: m });
  }
  return rows.reverse();
}

export function ChatScreen() {
  const space = useOpenSpace();
  const { messages, latestSeq, sendText, remove, find } = useChat();
  const { partner, markRead } = useSync();
  const t = useTheme();
  const [selected, setSelected] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | undefined>();

  useFocusEffect(
    useCallback(() => {
      if (latestSeq) markRead(latestSeq);
    }, [latestSeq, markRead]),
  );

  const rows = useMemo(() => buildRows(messages), [messages]);
  const accent = space.meta.accent;
  const partnerName = space.meta.name;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
        inverted
        data={rows}
        keyExtractor={(r) => (r.type === 'day' ? r.key : r.message.id)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: t.ink }]}>No messages yet</Text>
            <Text style={{ color: t.mut, textAlign: 'center' }}>Messages are end-to-end encrypted. Only the two of you can read them.</Text>
          </View>
        }
        renderItem={({ item }) =>
          item.type === 'day' ? (
            <Text style={[styles.day, { color: t.mut }]}>{item.label}</Text>
          ) : (
            <MessageBubble
              message={item.message}
              accent={accent}
              partnerName={partnerName}
              delivery={deliveryOf(item.message.seq, partner?.readSeq)}
              quoted={item.message.replyTo ? find(item.message.replyTo) : undefined}
              onLongPress={setSelected}
            />
          )
        }
      />
      <Composer
        accent={accent}
        partnerName={partnerName}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(undefined)}
        onSend={(text) => {
          sendText(text, replyTo?.id);
          setReplyTo(undefined);
        }}
      />
      <MessageActions
        message={selected}
        onClose={() => setSelected(null)}
        onReply={setReplyTo}
        onCopy={(m) => m.text && Clipboard.setStringAsync(m.text)}
        onDelete={(m) => remove(m.id)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingVertical: 10, flexGrow: 1 },
  day: { textAlign: 'center', fontSize: 12, fontWeight: '600', marginVertical: 10 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 6, transform: [{ scaleY: -1 }] },
  emptyTitle: { fontSize: 17, fontWeight: '600' },
});
