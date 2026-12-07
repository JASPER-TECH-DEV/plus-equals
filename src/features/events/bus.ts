type Listener = (spaceId: string) => void;

const changeListeners = new Set<Listener>();
const outboxListeners = new Set<Listener>();
const userListeners = new Set<() => void>();
let userId: string | null = null;

/** Lets screens and the sync engine react to each other without importing each other. */
export const bus = {
  /** The local event store changed for this space (new local or remote events). */
  changed(spaceId: string) {
    changeListeners.forEach((l) => l(spaceId));
  },
  onChanged(listener: Listener) {
    changeListeners.add(listener);
    return () => void changeListeners.delete(listener);
  },

  /** New local events are waiting to be sent. */
  outbox(spaceId: string) {
    outboxListeners.forEach((l) => l(spaceId));
  },
  onOutbox(listener: Listener) {
    outboxListeners.add(listener);
    return () => void outboxListeners.delete(listener);
  },

  get userId() {
    return userId;
  },
  setUserId(id: string | null) {
    if (id === userId) return;
    userId = id;
    userListeners.forEach((l) => l());
  },
  onUserChanged(listener: () => void) {
    userListeners.add(listener);
    return () => void userListeners.delete(listener);
  },
};
