import { Accelerometer } from 'expo-sensors';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useSession } from './session';

const READINGS_TO_LOCK = 3;
const THRESHOLD = 0.85;
// Android reports +1 g on z for a phone lying face up, iOS reports -1 g.
const FACE_DOWN_SIGN = Platform.OS === 'ios' ? 1 : -1;

/** Locks the space as soon as the phone is laid face down. */
export function FaceDownLock() {
  const { lock } = useSession();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let streak = 0;
    Accelerometer.setUpdateInterval(200);
    const sub = Accelerometer.addListener(({ z }) => {
      streak = z * FACE_DOWN_SIGN > THRESHOLD ? streak + 1 : 0;
      if (streak >= READINGS_TO_LOCK) lock();
    });
    return () => sub.remove();
  }, [lock]);

  return null;
}
