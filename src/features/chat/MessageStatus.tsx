import { Ionicons } from '@expo/vector-icons';

export type Delivery = 'pending' | 'sent' | 'seen';

export function deliveryOf(seq: number | null, partnerReadSeq: number | undefined): Delivery {
  if (seq === null) return 'pending';
  return partnerReadSeq !== undefined && partnerReadSeq >= seq ? 'seen' : 'sent';
}

const LABELS: Record<Delivery, string> = { pending: 'Sending', sent: 'Sent', seen: 'Seen' };

export function MessageStatus({ delivery, color, seenColor }: { delivery: Delivery; color: string; seenColor: string }) {
  const name = delivery === 'pending' ? 'time-outline' : delivery === 'sent' ? 'checkmark' : 'checkmark-done';
  return <Ionicons name={name} size={14} color={delivery === 'seen' ? seenColor : color} accessibilityLabel={LABELS[delivery]} />;
}
