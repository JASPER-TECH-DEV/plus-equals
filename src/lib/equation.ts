// The "Me + Someone = Something" equation behind every space.
import type { SpaceMeta } from './vault';

export const ME = 'Me';
export const UNKNOWN = '?';
export const MAX_TERM = 30;

/** Trims both terms; an empty result becomes "?". */
export function cleanTerms(name: string, result: string | undefined): { name: string; result: string } {
  const r = (result ?? '').trim();
  return { name: name.trim(), result: r || UNKNOWN };
}

export function resultOf(meta: Pick<SpaceMeta, 'result'>): string {
  return meta.result?.trim() || UNKNOWN;
}

/** "Me + Sara = love" — for accessibility labels and plain text. */
export function equationText(meta: Pick<SpaceMeta, 'name' | 'result'>): string {
  return `${ME} + ${meta.name} = ${resultOf(meta)}`;
}

/** Short examples cycled as placeholders on the create screen. */
export const EXAMPLES: readonly { name: string; result: string }[] = [
  { name: 'Sara', result: 'love' },
  { name: 'Lina', result: 'business' },
  { name: 'Omar', result: "Mum's 60th" },
  { name: 'Dad', result: 'care plan' },
  { name: 'groceries', result: 'Sunday' },
];
