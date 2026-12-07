import { mkdir } from 'node:fs/promises';
import { buildApp } from './app.ts';
import { Blobs } from './blobs.ts';
import { loadConfig } from './config.ts';
import { postgres } from './db.ts';
import { migrate } from './migrate.ts';
import { pushSender } from './push.ts';

try {
  process.loadEnvFile();
} catch {
  // No .env file: settings come from the environment (systemd, CI).
}

const config = loadConfig();
const db = postgres(config.databaseUrl);
await migrate(db, (msg) => console.log(msg));
await mkdir(config.blobDir, { recursive: true });

const { app } = await buildApp({ db, config, blobs: new Blobs(config.blobDir), sender: pushSender(config.vapid), logger: true });

const shutdown = async () => {
  await app.close();
  await db.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await app.listen({ host: config.host, port: config.port });
