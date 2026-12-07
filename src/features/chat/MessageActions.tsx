import type { Message } from '@/features/events/projection';
import { ActionSheet, SheetAction } from '@/shared/ui';

type Props = {
  message: Message | null;
  onClose: () => void;
  onReply: (m: Message) => void;
  onCopy?: (m: Message) => void;
  onDelete: (m: Message) => void;
};

export function MessageActions({ message, onClose, onReply, onCopy, onDelete }: Props) {
  const actions: SheetAction[] = [];
  if (message) {
    actions.push({ label: 'Reply', run: () => onReply(message) });
    if (message.text && onCopy) actions.push({ label: 'Copy text', run: () => onCopy(message) });
    if (message.mine) actions.push({ label: 'Delete for both', run: () => onDelete(message), danger: true });
  }
  return <ActionSheet visible={!!message} actions={actions} onClose={onClose} />;
}
