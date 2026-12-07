// Web storage: DEVELOPMENT PREVIEW ONLY.
// Browsers have no hardware keystore, so the device secret sits in
// localStorage next to the data. Fine for testing the UI in a browser;
// never ship the web build as the real product.
const ls = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};
const mem = new Map<string, string>();
const get = async (k: string) => ls()?.getItem(k) ?? mem.get(k) ?? null;
const set = async (k: string, v: string) => {
  const s = ls();
  if (s) s.setItem(k, v);
  else mem.set(k, v);
};

export const store = {
  getSecret: (name: string) => get('secret:' + name),
  setSecret: (name: string, value: string) => set('secret:' + name, value),
  getItem: get,
  setItem: set,
  removeItem: async (key: string) => {
    ls()?.removeItem(key);
    mem.delete(key);
  },
};
