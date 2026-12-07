import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import type { Message } from '@/features/events/projection';
import type { MediaRef } from '@/features/events/types';
import { saveOrShare } from '@/features/media/files';
import { loadMedia } from '@/features/media/media';
import { pickDocument, pickPhoto } from '@/features/media/pickers';
import { PhotoViewer } from '@/features/media/ui/PhotoViewer';
import { useMediaUpload } from '@/features/media/useMediaUpload';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { formatDay } from '@/shared/time';
import { IconButton, useToast } from '@/shared/ui';
import { AttachChoice, AttachMenu } from './AttachMenu';
import { Composer } from './Composer';
import { MessageActions } from './MessageActions';
import { MessageBubble } from './MessageBubble';
import { MessageMedia } from './MessageMedia';
import { deliveryOf } from './MessageStatus';
import { useChat } from './useChat';
import { Recording, VoiceRecorder } from './VoiceRecorder';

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
  const { messages, latestSeq, sendText, sendMedia, edit, react, remove, find } = useChat();
  const { partner, markRead, setTyping } = useSync();
  const t = useTheme();
  const { toast, show } = useToast();
  const { upload, busy } = useMediaUpload(show);
  const [selected, setSelected] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | undefined>();
  const [editing, setEditing] = useState<Message | undefined>();
  const [attaching, setAttaching] = useState(false);
  const [recording, setRecording] = useState(false);
  const [viewing, setViewing] = useState<MediaRef | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (latestSeq) markRead(latestSeq);
    }, [latestSeq, markRead]),
  );

  const rows = useMemo(() => buildRows(messages), [messages]);
  const accent = space.meta.accent;
  const partnerName = space.meta.name;

  async function attach(choice: AttachChoice) {
    const kind = choice === 'file' ? 'file' : 'photo';
    const media = await upload(() => (choice === 'file' ? pickDocument() : pickPhoto(choice)));
    if (!media) return;
    await sendMedia({ media, kind }, undefined, replyTo?.id);
    setReplyTo(undefined);
  }

  async function sendVoice({ bytes, mime, durationMs, name }: Recording) {
    const media = await upload(async () => ({ bytes, info: { mime, name } }), { durationMs });
    if (!media) return;
    await sendMedia({ media, kind: 'voice' }, undefined, replyTo?.id);
    setReplyTo(undefined);
  }

  async function savePhoto(media: MediaRef) {
    try {
      await saveOrShare(await loadMedia(media), media.name ?? 'photo.jpg', media.mime);
    } catch {
      show('Could not save the photo');
    }
  }

  const actions = (
    <>
      {!recording && (busy ? <ActivityIndicator color={accent} style={styles.busy} /> : <IconButton name="add-circle-outline" label="Attach" onPress={() => setAttaching(true)} color={accent} />)}
      <VoiceRecorder accent={accent} onDone={sendVoice} onActiveChange={setRecording} onDenied={() => show('Allow the microphone to record voice messages')} />
    </>
  );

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
              media={
                item.message.media && (
                  <MessageMedia
                    message={item.message}
                    fg={item.message.mine ? '#fff' : t.ink}
                    sub={item.message.mine ? 'rgba(255,255,255,0.45)' : t.line}
                    onOpenPhoto={setViewing}
                  />
                )
              }
            />
          )
        }
      />
      <Composer
        key={editing?.id ?? 'new'}
        accent={accent}
        partnerName={partnerName}
        replyTo={replyTo}
        recording={recording}
        onTyping={setTyping}
        onCancelReply={() => setReplyTo(undefined)}
        editing={editing}
        onCancelEdit={() => setEditing(undefined)}
        onSend={(text) => {
          if (editing) {
            if (text.trim() !== editing.text) edit(editing, text);
            setEditing(undefined);
            return;
          }
          sendText(text, replyTo?.id);
          setReplyTo(undefined);
        }}
        actions={actions}
      />
      {toast}
      <AttachMenu visible={attaching} onClose={() => setAttaching(false)} onPick={attach} />
      <PhotoViewer media={viewing} onClose={() => setViewing(null)} onSave={savePhoto} />
      <MessageActions
        message={selected}
        onClose={() => setSelected(null)}
        onReply={setReplyTo}
        onReact={react}
        onEdit={setEditing}
        onCopy={(m) => m.text && Clipboard.setStringAsync(m.text)}
        onDelete={remove}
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
  busy: { width: 42, height: 42 },
});
