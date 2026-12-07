import { usePreventScreenCapture } from 'expo-screen-capture';
import { ReactNode } from 'react';
import { Platform } from 'react-native';
import { BackToCalculator } from './BackToCalculator';
import { FaceDownLock } from './FaceDownLock';
import { IdleLock } from './IdleLock';
import { useSession } from './session';

function NoScreenCapture() {
  usePreventScreenCapture('space');
  return null;
}

/**
 * Renders its children only while a space is unlocked; otherwise returns to the calculator.
 * While open, the space locks on inactivity or when the phone is laid face down.
 */
export function SpaceGuard({ children }: { children: ReactNode }) {
  const { space } = useSession();
  if (!space) return <BackToCalculator />;
  return (
    <IdleLock>
      {Platform.OS !== 'web' && <NoScreenCapture />}
      <FaceDownLock />
      {children}
    </IdleLock>
  );
}
