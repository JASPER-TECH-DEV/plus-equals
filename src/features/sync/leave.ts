import { api } from './api';
import { backendConfigured, currentUserId } from './client';

/** Leaves the space on the server. The last one out also deletes its files. */
export async function leaveSpace(spaceId: string) {
  if (!backendConfigured || !(await currentUserId())) return;
  const members = await api.members(spaceId);
  if (members.length <= 1) {
    const bucket = api.storage();
    const { data } = await bucket.list(spaceId, { limit: 1000 });
    if (data?.length) await bucket.remove(data.map((f) => `${spaceId}/${f.name}`));
  }
  await api.leaveSpace(spaceId);
}
