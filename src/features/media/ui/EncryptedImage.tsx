import { Ionicons } from '@expo/vector-icons';
import { Image, ImageStyle } from 'expo-image';
import { ActivityIndicator, StyleProp, StyleSheet, View } from 'react-native';
import type { MediaRef } from '@/features/events/types';
import { useTheme } from '@/shared/theme';
import { useImageUri } from '../useMedia';

type Props = { media: MediaRef; style?: StyleProp<ImageStyle>; fit?: 'cover' | 'contain' };

export function EncryptedImage({ media, style, fit = 'cover' }: Props) {
  const { uri, failed } = useImageUri(media);
  const t = useTheme();

  if (!uri) {
    return (
      <View style={[styles.placeholder, { backgroundColor: t.card }, style as object]}>
        {failed ? <Ionicons name="image-outline" size={28} color={t.mut} accessibilityLabel="Photo unavailable" /> : <ActivityIndicator color={t.mut} />}
      </View>
    );
  }
  return <Image source={{ uri }} style={style} contentFit={fit} accessibilityIgnoresInvertColors />;
}

const styles = StyleSheet.create({
  placeholder: { alignItems: 'center', justifyContent: 'center' },
});
