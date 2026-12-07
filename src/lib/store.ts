// Native storage (iOS / Android).
// - Secrets (the device secret) live in the OS keystore via expo-secure-store,
//   readable only while the phone is unlocked and never synced to backups.
// - Everything else is already encrypted, and lives in SQLite's key-value store.
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

const SECRET_OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const store = {
  getSecret: (name: string) => SecureStore.getItemAsync(name, SECRET_OPTS),
  setSecret: (name: string, value: string) => SecureStore.setItemAsync(name, value, SECRET_OPTS),
  getItem: (key: string) => Storage.getItemAsync(key),
  setItem: (key: string, value: string) => Storage.setItemAsync(key, value),
  removeItem: async (key: string) => {
    await Storage.removeItemAsync(key);
  },
};
