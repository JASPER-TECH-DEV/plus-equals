import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/features/vault/session';
import { unlock } from '@/features/vault/vault';
import { Display } from './Display';
import { Keypad, keySize } from './Keypad';
import { formatDisplay, initialCalc, Key, pendingCode, press } from './logic';

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

export function CalculatorScreen({ memory = false }: { memory?: boolean }) {
  const [calc, setCalc] = useState(initialCalc);
  const busy = useRef(false);
  const session = useSession();
  const router = useRouter();
  const { width, height } = useWindowDimensions();

  async function tryCode(code: string, createIfNew: boolean) {
    if (busy.current) return;
    busy.current = true;
    try {
      // Let the display update before the deliberately slow key derivation.
      await nextFrame();
      const space = await unlock(code);
      if (space) {
        setCalc(initialCalc);
        session.open(space);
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

  function onKey(key: Key) {
    const { state, code } = press(calc, key);
    setCalc(state);
    if (code) tryCode(code, false);
  }

  function onHoldEquals() {
    const code = pendingCode(calc);
    setCalc(press(calc, '=').state);
    if (code) tryCode(code, true);
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.inner}>
        <Display value={formatDisplay(calc.cur)} memory={memory} />
        <Keypad
          size={keySize(width, height)}
          clearLabel={calc.cur !== '0' && !calc.fresh ? 'C' : 'AC'}
          activeOp={calc.fresh ? calc.op : null}
          onKey={onKey}
          onHoldEquals={onHoldEquals}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: 440, paddingBottom: 16 },
});
