export type SpaceMeta = {
  /** What this person calls the space, usually the partner's name. Never shared. */
  name: string;
  accent: string;
  createdAt: number;
};

/** Content keys by epoch. A new epoch starts whenever a partner is removed. */
export type Keyring = { epoch: number; keys: Record<number, Uint8Array> };

export type Unlocked = {
  id: string;
  /** Device-only key for this space's local records. */
  localKey: Uint8Array;
  keyring: Keyring;
  meta: SpaceMeta;
};

export type Note = { id: string; title: string; body: string; updatedAt: number };
