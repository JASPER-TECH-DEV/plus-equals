import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

const SECRET_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * Secrets go to the OS keystore. Everything else stored here is already
 * encrypted by the caller, so a plain SQLite key-value table is enough.
 */
export const store = {
  getSecret: (name: string) => SecureStore.getItemAsync(name, SECRET_OPTIONS),
  setSecret: (name: string, value: string) => SecureStore.setItemAsync(name, value, SECRET_OPTIONS),
  getItem: (key: string) => Storage.getItemAsync(key),
  setItem: (key: string, value: string) => Storage.setItemAsync(key, value),
  removeItem: async (key: string) => {
    await Storage.removeItemAsync(key);
  },
};
