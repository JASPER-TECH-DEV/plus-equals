const memory = new Map<string, string>();

function local(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const get = async (key: string) => local()?.getItem(key) ?? memory.get(key) ?? null;

const set = async (key: string, value: string) => {
  const ls = local();
  if (ls) ls.setItem(key, value);
  else memory.set(key, value);
};

export const store = {
  getSecret: (name: string) => get(`secret:${name}`),
  setSecret: (name: string, value: string) => set(`secret:${name}`, value),
  getItem: get,
  setItem: set,
  removeItem: async (key: string) => {
    local()?.removeItem(key);
    memory.delete(key);
  },
};
