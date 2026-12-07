// Pings the partner's devices that a space has something new. The payload
// never says what or where: the notification reads like a calculator's.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY');
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY');
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com';

const THROTTLE_MS = 30_000;
const MESSAGE = { title: 'Calculator', body: 'Calculation complete' };

if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

type Target = { endpoint: string; kind: 'web' | 'expo'; keys: { p256dh: string; auth: string } | null };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function sendWeb(target: Target): Promise<boolean> {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE || !target.keys) return true;
  try {
    await webpush.sendNotification({ endpoint: target.endpoint, keys: target.keys }, JSON.stringify(MESSAGE), { TTL: 86_400, urgency: 'normal', topic: 'calc' });
    return true;
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    return status !== 404 && status !== 410;
  }
}

async function sendExpo(targets: Target[]): Promise<string[]> {
  if (!targets.length) return [];
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(targets.map((t) => ({ to: t.endpoint, ...MESSAGE, sound: 'default', channelId: 'calc', priority: 'high' }))),
  });
  if (!res.ok) return [];
  const { data } = (await res.json()) as { data: { status: string; details?: { error?: string } }[] };
  return targets.filter((_, i) => data[i]?.details?.error === 'DeviceNotRegistered').map((t) => t.endpoint);
}

async function claimSlot(userId: string): Promise<boolean> {
  const now = new Date();
  const { data } = await admin.from('push_throttle').select('last_sent').eq('user_id', userId).maybeSingle();
  if (data && now.getTime() - Date.parse(data.last_sent) < THROTTLE_MS) return false;
  await admin.from('push_throttle').upsert({ user_id: userId, last_sent: now.toISOString() });
  return true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405);

  const authorization = req.headers.get('Authorization');
  if (!authorization) return reply(401);
  const caller = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: auth } = await caller.auth.getUser();
  if (!auth.user) return reply(401);

  const { space } = (await req.json().catch(() => ({}))) as { space?: string };
  if (!space) return reply(400);

  // Row level security only shows members of spaces the caller belongs to.
  const { data: members, error } = await caller.from('space_members').select('user_id').eq('space_id', space);
  if (error || !members?.some((m) => m.user_id === auth.user.id)) return reply(403);

  let sent = 0;
  for (const { user_id } of members.filter((m) => m.user_id !== auth.user.id)) {
    if (!(await claimSlot(user_id))) continue;
    const { data: targets } = await admin.from('push_targets').select('endpoint, kind, keys').eq('user_id', user_id);
    const list = (targets ?? []) as Target[];
    const dead: string[] = [];
    for (const target of list.filter((t) => t.kind === 'web')) {
      if (!(await sendWeb(target))) dead.push(target.endpoint);
    }
    dead.push(...(await sendExpo(list.filter((t) => t.kind === 'expo'))));
    if (dead.length) await admin.from('push_targets').delete().in('endpoint', dead);
    sent += list.length - dead.length;
  }
  return reply(200, { sent });
});
