const DAY = 86_400_000;

function sameDay(a: Date, b: Date) {
  return a.toDateString() === b.toDateString();
}

export function formatClock(t: number): string {
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDay(t: number, now = Date.now()): string {
  const d = new Date(t);
  const today = new Date(now);
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, new Date(now - DAY))) return 'Yesterday';
  return d.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
}

export function formatWhen(t: number, now = Date.now()): string {
  const day = formatDay(t, now);
  return day === 'Today' ? formatClock(t) : day;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}
