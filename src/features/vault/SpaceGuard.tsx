import { usePreventScreenCapture } from 'expo-screen-capture';
import { ReactNode } from 'react';
import { Platform } from 'react-native';
import { BackToCalculator } from './BackToCalculator';
import { useSession } from './session';

function NoScreenCapture() {
  usePreventScreenCapture('space');
  return null;
}

/** Renders its children only while a space is unlocked; otherwise returns to the calculator. */
export function SpaceGuard({ children }: { children: ReactNode }) {
  const { space } = useSession();
  if (!space) return <BackToCalculator />;
  return (
    <>
      {Platform.OS !== 'web' && <NoScreenCapture />}
      {children}
    </>
  );
}
