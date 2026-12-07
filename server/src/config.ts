export type Config = {
  host: string;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  blobDir: string;
  trustProxy: boolean;
  /** Web origins allowed to call the API from a browser, such as the PWA's. */
  allowedOrigins: string[];
  /** Refuse every write: used while copying data to a new backend. */
  readOnly: boolean;
  /** When set, apps are told to move to this Supabase project. */
  movedTo: { url: string; anonKey: string } | null;
  vapid: { publicKey: string; privateKey: string; subject: string } | null;
  /** Unlocks the usage numbers at /admin. Without it the page is off. */
  adminToken: string | null;
  /** nginx log of landing page visits and APK downloads, written without IPs. */
  downloadLog: string | null;
};

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const jwtSecret = required(env, 'JWT_SECRET');
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const adminToken = env.ADMIN_TOKEN || null;
  if (adminToken && adminToken.length < 32) throw new Error('ADMIN_TOKEN must be at least 32 characters');
  const vapidPublic = env.VAPID_PUBLIC_KEY;
  const vapidPrivate = env.VAPID_PRIVATE_KEY;
  return {
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 8787),
    databaseUrl: required(env, 'DATABASE_URL'),
    jwtSecret,
    blobDir: env.BLOB_DIR ?? './data/blobs',
    trustProxy: env.TRUST_PROXY !== 'false',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    readOnly: env.READ_ONLY === 'true',
    movedTo:
      env.MOVED_TO_SUPABASE_URL && env.MOVED_TO_SUPABASE_ANON_KEY
        ? { url: env.MOVED_TO_SUPABASE_URL, anonKey: env.MOVED_TO_SUPABASE_ANON_KEY }
        : null,
    vapid:
      vapidPublic && vapidPrivate
        ? { publicKey: vapidPublic, privateKey: vapidPrivate, subject: env.VAPID_SUBJECT ?? 'mailto:admin@example.com' }
        : null,
    adminToken,
    downloadLog: env.DOWNLOAD_LOG || null,
  };
}
