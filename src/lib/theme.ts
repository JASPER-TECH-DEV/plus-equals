import { useColorScheme } from 'react-native';

export const ACCENTS = ['#0f766e', '#be185d', '#2563eb', '#c2410c', '#4d7c0f', '#7c3aed', '#52525b'];

const light = { bg: '#ffffff', ink: '#141414', mut: '#62656a', line: '#e4e5e7', card: '#f2f3f5', danger: '#d92d20' };
const dark = { bg: '#111112', ink: '#efefef', mut: '#9a9da3', line: '#26272a', card: '#1d1e20', danger: '#ff6b5e' };

export type Theme = typeof light;
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export function when(t: number): string {
  const d = new Date(t);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const y = new Date(now.getTime() - 86400000);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}
