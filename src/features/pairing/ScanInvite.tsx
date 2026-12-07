import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui';
import { decodeInvite, Invite } from './invite';

export function ScanInvite({ accent, onInvite }: { accent: string; onInvite: (invite: Invite) => void }) {
  const t = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const handled = useRef(false);

  function accept(raw: string) {
    if (handled.current) return;
    const invite = decodeInvite(raw);
    if (!invite) {
      setError('That is not a Plus Equals invite.');
      return;
    }
    handled.current = true;
    onInvite(invite);
  }

  return (
    <View>
      {pasting ? (
        <>
          <TextInput
            value={text}
            onChangeText={(v) => {
              setText(v);
              setError('');
            }}
            placeholder="pe1…"
            placeholderTextColor={t.mut}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            style={[styles.paste, { color: t.ink, backgroundColor: t.card, borderColor: t.line }]}
          />
          <View style={styles.row}>
            <Button label="Scan instead" onPress={() => setPasting(false)} />
            <Button label="Continue" onPress={() => accept(text)} primary color={accent} />
          </View>
        </>
      ) : permission?.granted ? (
        <>
          <View style={styles.camera}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => accept(data)}
            />
          </View>
          <View style={styles.row}>
            <Button label="Paste invite text" onPress={() => setPasting(true)} />
          </View>
        </>
      ) : (
        <>
          <Text style={[styles.text, { color: t.mut }]}>Scan the QR code on your partner&apos;s phone. The camera is only used for this.</Text>
          <View style={styles.row}>
            <Button label="Paste text" onPress={() => setPasting(true)} />
            <Button label="Use camera" onPress={requestPermission} primary color={accent} />
          </View>
        </>
      )}
      {!!error && <Text style={[styles.text, { color: t.danger, marginTop: 10 }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  camera: { width: '100%', aspectRatio: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' },
  paste: { minHeight: 110, borderRadius: 12, borderWidth: 1, padding: 12, fontSize: 14, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  text: { fontSize: 14, lineHeight: 20 },
});
