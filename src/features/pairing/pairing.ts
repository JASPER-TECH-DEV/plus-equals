import { api } from '@/features/sync/api';
import { ensureUser } from '@/features/sync/client';
import type { Unlocked } from '@/features/vault/types';
import { createSpace } from '@/features/vault/vault';
import { encodeInvite, Invite, INVITE_TTL_SECONDS, newInviteToken } from './invite';

export async function createInvite(space: Unlocked): Promise<{ text: string; expiresAt: number }> {
  await ensureUser();
  await api.createSpace(space.id);
  const { token, hash } = newInviteToken();
  const expiresAt = await api.createInvite(space.id, hash, INVITE_TTL_SECONDS);
  return { text: encodeInvite({ spaceId: space.id, token, keyring: space.keyring }), expiresAt: Date.parse(expiresAt) };
}

export type JoinError = 'invalid' | 'full' | 'code-taken' | 'already-joined' | 'offline';

/** Joins on the server first, so a failed join never leaves a half-made local space. */
export async function joinWithInvite(
  code: string,
  invite: Invite,
  look: { name: string; accent: string },
): Promise<{ space: Unlocked } | { error: JoinError }> {
  try {
    await ensureUser();
    await api.joinSpace(invite.spaceId, invite.token);
  } catch (e) {
    const reason = (e as { code?: string }).code;
    if (reason === 'P0002') return { error: 'invalid' };
    if (reason === 'P0001') return { error: 'full' };
    return { error: 'offline' };
  }
  try {
    return { space: await createSpace(code, { ...look, join: { id: invite.spaceId, keyring: invite.keyring } }) };
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    return { error: message === 'code-taken' || message === 'already-joined' ? message : 'invalid' };
  }
}
