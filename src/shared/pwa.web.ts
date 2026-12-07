/** Installs the offline shell in production builds. */
export function registerServiceWorker() {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
