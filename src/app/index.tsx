// The calculator. It is a real calculator first; a code + "=" opens a space,
// and holding "=" on a new code starts creating one. A wrong code does nothing
// visible: no error, no delay difference, no hint that spaces exist.
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDisplay, initialCalc, Key, pendingCode, press } from '@/lib/calc';
import { useSession } from '@/lib/session';
import { unlock } from '@/lib/vault';

const ROWS: Key[][] = [
  ['AC', '±', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];
const OPS = ['÷', '×', '−', '+', '='];
const FNS = ['AC', '±', '%'];
const ORANGE = '#ff9f0a';

const nextFrame = () => new Promise((r) => setTimeout(r, 0));

export default function Calculator() {
  const [calc, setCalc] = useState(initialCalc);
  const busy = useRef(false);
  const session = useSession();
  const router = useRouter();
  const { width, height } = useWindowDimensions();

  const pad = 16;
  const gap = 12;
  const w = Math.min(width, 440);
  const size = Math.min((w - pad * 2 - gap * 3) / 4, (height - 260) / 5 - gap);

  async function tryCode(code: string, createIfNew: boolean) {
    if (busy.current) return;
    busy.current = true;
    try {
      await nextFrame(); // let the display update before the slow key derivation
      const u = await unlock(code);
      if (u) {
        setCalc(initialCalc);
        session.open(u);
        router.push('/space');
      } else if (createIfNew) {
        setCalc(initialCalc);
        session.setPendingCode(code);
        router.push('/create');
      }
    } finally {
      busy.current = false;
    }
  }

  function onKey(k: Key) {
    const { state, code } = press(calc, k);
    setCalc(state);
    if (code) tryCode(code, false);
  }

  function onHoldEquals() {
    const code = pendingCode(calc);
    setCalc(press(calc, '=').state);
    if (code) tryCode(code, true);
  }

  const shown = formatDisplay(calc.cur);
  const acLabel = calc.cur !== '0' && !calc.fresh ? 'C' : 'AC';

  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={[s.inner, { maxWidth: 440 }]}>
        <View style={s.display}>
          <Text style={s.displayText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} accessibilityLiveRegion="polite">
            {shown}
          </Text>
        </View>
        <View style={{ paddingHorizontal: pad, gap }}>
          {ROWS.map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', gap }}>
              {row.map((k) => {
                const isOp = OPS.includes(k);
                const isFn = FNS.includes(k);
                const on = calc.op === k && calc.fresh;
                const zero = k === '0';
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={k === 'AC' ? acLabel : k}
                    onPress={() => onKey(k)}
                    onLongPress={k === '=' ? onHoldEquals : undefined}
                    delayLongPress={600}
                    style={({ pressed }) => [
                      s.key,
                      { height: size, width: zero ? size * 2 + gap : size, borderRadius: size / 2 },
                      zero && { alignItems: 'flex-start', paddingLeft: size * 0.38 },
                      { backgroundColor: on ? '#fff' : isOp ? ORANGE : isFn ? '#a5a5a5' : '#333335' },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={[s.keyText, { fontSize: size * (isOp ? 0.46 : isFn ? 0.34 : 0.4), color: on ? ORANGE : isFn ? '#000' : '#fff' }]}>
                      {k === 'AC' ? acLabel : k}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', alignItems: 'center' },
  inner: { flex: 1, width: '100%', paddingBottom: 16 },
  display: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 26, paddingBottom: 8 },
  displayText: { color: '#fff', fontSize: 88, fontWeight: '300', textAlign: 'right', letterSpacing: -1 },
  key: { alignItems: 'center', justifyContent: 'center' },
  keyText: { fontWeight: '500' },
});
