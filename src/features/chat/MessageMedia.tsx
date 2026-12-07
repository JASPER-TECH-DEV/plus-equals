import { Pressable, StyleSheet } from 'react-native';
import type { Message } from '@/features/events/projection';
import type { MediaRef } from '@/features/events/types';
import { EncryptedImage } from '@/features/media/ui/EncryptedImage';
import { FileCard } from '@/features/media/ui/FileCard';
import { VoicePlayer } from '@/features/media/ui/VoicePlayer';

const MAX_PHOTO = 240;

type Props = { message: Message; fg: string; sub: string; onOpenPhoto: (media: MediaRef) => void };

function photoSize(media: MediaRef) {
  const ratio = media.width && media.height ? media.width / media.height : 1;
  return ratio >= 1 ? { width: MAX_PHOTO, height: MAX_PHOTO / ratio } : { width: MAX_PHOTO * ratio, height: MAX_PHOTO };
}

export function MessageMedia({ message, fg, sub, onOpenPhoto }: Props) {
  const media = message.media;
  if (!media) return null;
  switch (message.kind) {
    case 'photo':
      return (
        <Pressable onPress={() => onOpenPhoto(media)} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
          <EncryptedImage media={media} style={[styles.photo, photoSize(media)]} />
        </Pressable>
      );
    case 'voice':
      return <VoicePlayer media={media} color={fg} track={sub} />;
    default:
      return <FileCard media={media} color={fg} sub={sub} />;
  }
}

const styles = StyleSheet.create({
  photo: { borderRadius: 12, marginTop: 2 },
});
