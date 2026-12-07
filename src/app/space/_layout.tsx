// Everything under /space needs an unlocked key. Locking (button, Esc,
// app going to background) clears the session and this redirects home.
import { Stack } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { Platform } from 'react-native';
import { BackToCalculator } from '@/components/BackToCalculator';
import { useSession } from '@/lib/session';

function NoScreenCapture() {
  usePreventScreenCapture('space');
  return null;
}

export default function SpaceLayout() {
  const { space } = useSession();
  if (!space) return <BackToCalculator />;
  return (
    <>
      {Platform.OS !== 'web' && <NoScreenCapture />}
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
