import { useColorScheme } from 'react-native';

export const ACCENTS = ['#0f766e', '#be185d', '#2563eb', '#c2410c', '#4d7c0f', '#7c3aed', '#52525b'];

const light = {
  bg: '#ffffff',
  ink: '#141414',
  mut: '#62656a',
  line: '#e4e5e7',
  card: '#f2f3f5',
  danger: '#d92d20',
  bubbleIn: '#eceef1',
};

const dark: Theme = {
  bg: '#111112',
  ink: '#efefef',
  mut: '#9a9da3',
  line: '#26272a',
  card: '#1d1e20',
  danger: '#ff6b5e',
  bubbleIn: '#232427',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
