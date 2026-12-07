import { api } from './api';
import { backendConfigured, currentUserId } from './client';

/** Leaves the space on the server. The last one out also deletes its files. */
export async function leaveSpace(spaceId: string) {
  if (!backendConfigured || !(await currentUserId())) return;
  const members = await api.members(spaceId);
  if (members.length <= 1) {
    await api.removeFiles(await api.listFiles(spaceId));
  }
  await api.leaveSpace(spaceId);
}
