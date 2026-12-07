import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Db } from './db.ts';

const DIR = fileURLToPath(new URL('../migrations/', import.meta.url));

export async function migrate(db: Db, log: (msg: string) => void = () => undefined) {
  await db.query(`create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`);
  const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).map((r) => r.name));
  const files = (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort();
  for (const name of files) {
    if (done.has(name)) continue;
    const sql = await readFile(DIR + name, 'utf8');
    await db.tx(async (q) => {
      await q.query(sql);
      await q.query('insert into schema_migrations (name) values ($1)', [name]);
    });
    log(`applied ${name}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('./config.ts');
  const { postgres } = await import('./db.ts');
  const db = postgres(loadConfig().databaseUrl);
  await migrate(db, console.log);
  await db.close();
}
