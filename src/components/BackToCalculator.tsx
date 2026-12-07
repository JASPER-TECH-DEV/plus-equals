// Returns to the existing calculator screen instead of stacking a new one,
// so locking never leaves a second calculator (or the space) in history.
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

export function BackToCalculator() {
  const router = useRouter();
  useEffect(() => {
    if (router.canDismiss()) router.dismissTo('/');
    else router.replace('/');
  }, [router]);
  return null;
}
