// The equation, written like a calculator tape:
//
//    Me
//  + Sara
//  ─────────
//  = love
import { ComponentRef, useRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { EXAMPLES, MAX_TERM, ME, resultOf } from '@/lib/equation';
import { useTheme } from '@/lib/theme';

type EditorProps = {
  name: string;
  result: string;
  onName: (v: string) => void;
  onResult: (v: string) => void;
  accent: string;
  autoFocus?: boolean;
  example?: number;
  onSubmit?: () => void;
  onBlur?: () => void;
};

export function EquationEditor({ name, result, onName, onResult, accent, autoFocus, example = 0, onSubmit, onBlur }: EditorProps) {
  const t = useTheme();
  const resultRef = useRef<ComponentRef<typeof TextInput>>(null);
  const ex = EXAMPLES[example % EXAMPLES.length];
  return (
    <View style={[s.tape, { backgroundColor: t.card }]}>
      <View style={s.row}>
        <Text style={[s.op, { color: 'transparent' }]}>+</Text>
        <Text style={[s.term, { color: t.mut }]}>{ME}</Text>
      </View>
      <View style={s.row}>
        <Text style={[s.op, { color: accent }]}>+</Text>
        <TextInput
          value={name}
          onChangeText={onName}
          placeholder={ex.name}
          placeholderTextColor={t.mut + '88'}
          maxLength={MAX_TERM}
          autoFocus={autoFocus}
          returnKeyType="next"
          onSubmitEditing={() => resultRef.current?.focus()}
          onBlur={onBlur}
          blurOnSubmit={false}
          accessibilityLabel="Plus: who or what this space is with"
          style={[s.term, s.input, { color: t.ink, borderBottomColor: t.line }]}
        />
      </View>
      <View style={[s.rule, { backgroundColor: t.ink }]} />
      <View style={s.row}>
        <Text style={[s.op, { color: accent }]}>=</Text>
        <TextInput
          ref={resultRef}
          value={result}
          onChangeText={onResult}
          placeholder={ex.result}
          placeholderTextColor={t.mut + '88'}
          maxLength={MAX_TERM}
          returnKeyType="done"
          onSubmitEditing={onSubmit}
          onBlur={onBlur}
          accessibilityLabel="Equals: what the two of you make together. Leave empty for a question mark."
          style={[s.term, s.input, { color: t.ink, borderBottomColor: t.line }]}
        />
      </View>
    </View>
  );
}

/** One-line equation for headers: "Me + Sara = love", operators in the accent. */
export function EquationLine({ name, result, accent, size = 17 }: { name: string; result?: string; accent: string; size?: number }) {
  const t = useTheme();
  const r = resultOf({ result });
  return (
    <Text
      numberOfLines={1}
      style={{ color: t.ink, fontSize: size, fontWeight: '600' }}
      accessibilityLabel={`${ME} plus ${name} equals ${r}`}
    >
      <Text style={{ color: t.mut, fontWeight: '500' }}>{ME} </Text>
      <Text style={{ color: accent }}>+ </Text>
      {name}
      <Text style={{ color: accent }}> = </Text>
      {r}
    </Text>
  );
}

const s = StyleSheet.create({
  tape: { borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  op: { width: 22, fontSize: 30, fontWeight: '300', textAlign: 'center' },
  term: { flex: 1, fontSize: 28, fontWeight: '500', letterSpacing: -0.3 },
  // minWidth 0 lets the field shrink on web, where inputs default to ~20 characters wide
  input: { minWidth: 0, width: '100%', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 48 },
  rule: { height: 2, marginLeft: 34, marginVertical: 4, opacity: 0.85, borderRadius: 1 },
});
