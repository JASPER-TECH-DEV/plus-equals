import type { MediaRef, SpaceEvent } from './types';

export type Message = {
  id: string;
  seq: number | null;
  mine: boolean;
  at: number;
  text?: string;
  media?: MediaRef;
  kind?: 'photo' | 'voice' | 'file';
  replyTo?: string;
  deleted: boolean;
  edited: boolean;
  /** One reaction per person. */
  reactions: { mine?: string; theirs?: string };
};

export type NoteItem = { id: string; title: string; body: string; updatedAt: number; editedByMe: boolean };
export type PhotoItem = { id: string; media: MediaRef; caption?: string; at: number; mine: boolean };
export type FileItem = { id: string; media: MediaRef; at: number; mine: boolean };

export type ActivityType =
  | 'opened'
  | 'message'
  | 'photo-message'
  | 'voice-message'
  | 'file-message'
  | 'message-deleted'
  | 'message-edited'
  | 'reacted'
  | 'note-edited'
  | 'note-deleted'
  | 'photo-added'
  | 'photo-deleted'
  | 'file-added'
  | 'file-deleted';

export type Activity = { id: string; type: ActivityType; mine: boolean; at: number; detail?: string };

export type SpaceState = {
  messages: Message[];
  notes: NoteItem[];
  photos: PhotoItem[];
  files: FileItem[];
  activity: Activity[];
};

export const emptySpaceState: SpaceState = { messages: [], notes: [], photos: [], files: [], activity: [] };

const COLLAPSE_EDITS_MS = 10 * 60_000;

export function project(events: SpaceEvent[]): SpaceState {
  const messages = new Map<string, Message>();
  const notes = new Map<string, NoteItem>();
  const photos = new Map<string, PhotoItem>();
  const files = new Map<string, FileItem>();
  const activity: Activity[] = [];

  const log = (e: SpaceEvent, type: ActivityType, detail?: string) => {
    const last = activity[activity.length - 1];
    const sameEdit = last && type === 'note-edited' && last.type === type && last.mine === e.mine && last.detail === detail;
    if (sameEdit && e.at - last.at < COLLAPSE_EDITS_MS) {
      last.at = e.at;
      return;
    }
    activity.push({ id: e.clientId, type, mine: e.mine, at: e.at, detail });
  };

  for (const e of events) {
    const p = e.payload;
    switch (p.t) {
      case 'msg': {
        if (messages.has(p.id)) break;
        messages.set(p.id, {
          id: p.id,
          seq: e.seq,
          mine: e.mine,
          at: e.at,
          text: p.text,
          media: p.media,
          kind: p.kind,
          replyTo: p.replyTo,
          deleted: false,
          edited: false,
          reactions: {},
        });
        log(e, p.kind === 'photo' ? 'photo-message' : p.kind === 'voice' ? 'voice-message' : p.kind === 'file' ? 'file-message' : 'message');
        break;
      }
      case 'msg.del': {
        const m = messages.get(p.id);
        if (m && m.mine === e.mine) {
          messages.set(p.id, { ...m, deleted: true, text: undefined, media: undefined });
          log(e, 'message-deleted');
        }
        break;
      }
      case 'msg.edit': {
        const m = messages.get(p.id);
        if (m && m.mine === e.mine && !m.deleted && m.text !== undefined) {
          messages.set(p.id, { ...m, text: p.text, edited: true });
          log(e, 'message-edited');
        }
        break;
      }
      case 'msg.react': {
        const m = messages.get(p.id);
        if (m && !m.deleted) {
          const side = e.mine ? 'mine' : 'theirs';
          messages.set(p.id, { ...m, reactions: { ...m.reactions, [side]: p.emoji ?? undefined } });
          if (p.emoji) log(e, 'reacted', p.emoji);
        }
        break;
      }
      case 'note.put':
        notes.set(p.id, { id: p.id, title: p.title, body: p.body, updatedAt: e.at, editedByMe: e.mine });
        log(e, 'note-edited', p.title || 'Untitled');
        break;
      case 'note.del': {
        const n = notes.get(p.id);
        if (n) {
          notes.delete(p.id);
          log(e, 'note-deleted', n.title || 'Untitled');
        }
        break;
      }
      case 'photo.add':
        photos.set(p.id, { id: p.id, media: p.media, caption: p.caption, at: e.at, mine: e.mine });
        log(e, 'photo-added');
        break;
      case 'photo.del':
        if (photos.delete(p.id)) log(e, 'photo-deleted');
        break;
      case 'file.add':
        files.set(p.id, { id: p.id, media: p.media, at: e.at, mine: e.mine });
        log(e, 'file-added', p.media.name);
        break;
      case 'file.del': {
        const f = files.get(p.id);
        if (f) {
          files.delete(p.id);
          log(e, 'file-deleted', f.media.name);
        }
        break;
      }
      case 'open':
        log(e, 'opened');
        break;
    }
  }

  return {
    messages: [...messages.values()],
    notes: [...notes.values()].sort((a, b) => b.updatedAt - a.updatedAt),
    photos: [...photos.values()].sort((a, b) => b.at - a.at),
    files: [...files.values()].sort((a, b) => b.at - a.at),
    activity: activity.reverse(),
  };
}
