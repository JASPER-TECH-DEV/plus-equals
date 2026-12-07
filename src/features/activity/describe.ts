import type { Activity } from '@/features/events/projection';

const quoted = (text?: string) => (text ? `“${text}”` : 'a file');

/** What happened, written to follow a name: "Sam sent a photo". */
export function describe(a: Activity): string {
  switch (a.type) {
    case 'opened':
      return 'opened the space';
    case 'message':
      return 'sent a message';
    case 'photo-message':
      return 'sent a photo';
    case 'voice-message':
      return 'sent a voice message';
    case 'file-message':
      return 'sent a file';
    case 'message-deleted':
      return 'deleted a message';
    case 'message-edited':
      return 'edited a message';
    case 'reacted':
      return `reacted ${a.detail ?? ''}`.trim();
    case 'note-edited':
      return `edited the note ${quoted(a.detail)}`;
    case 'note-deleted':
      return `deleted the note ${quoted(a.detail)}`;
    case 'photo-added':
      return 'added a photo to the gallery';
    case 'photo-deleted':
      return 'removed a photo from the gallery';
    case 'file-added':
      return `added ${quoted(a.detail)}`;
    case 'file-deleted':
      return `removed ${quoted(a.detail)}`;
  }
}

export const ACTIVITY_ICONS: Record<Activity['type'], string> = {
  opened: 'eye-outline',
  message: 'chatbubble-outline',
  'photo-message': 'image-outline',
  'voice-message': 'mic-outline',
  'file-message': 'attach-outline',
  'message-deleted': 'trash-outline',
  'message-edited': 'create-outline',
  reacted: 'heart-outline',
  'note-edited': 'create-outline',
  'note-deleted': 'trash-outline',
  'photo-added': 'images-outline',
  'photo-deleted': 'trash-outline',
  'file-added': 'folder-outline',
  'file-deleted': 'trash-outline',
};
