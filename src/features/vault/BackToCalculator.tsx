import { useRouter } from 'expo-router';
import { useEffect } from 'react';

/** Goes back to the existing calculator instead of stacking a new one. */
export function BackToCalculator() {
  const router = useRouter();
  useEffect(() => {
    if (router.canDismiss()) router.dismissTo('/');
    else router.replace('/');
  }, [router]);
  return null;
}
