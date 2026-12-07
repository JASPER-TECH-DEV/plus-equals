import { StyleSheet } from 'react-native';

export const section = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700', marginTop: 30 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  text: { fontSize: 14, marginTop: 4, marginBottom: 10, lineHeight: 20 },
  input: { height: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  row: { flexDirection: 'row', marginTop: 12, gap: 10 },
});
