import * as SQLite from 'expo-sqlite';
import type { EventRecord } from '../types';
import type { EventStore } from './types';

type Row = {
  client_id: string;
  space_id: string;
  seq: number | null;
  author: string | null;
  body: string;
  created_at: number;
  quiet: number;
};

let db: SQLite.SQLiteDatabase | null = null;

function database() {
  if (db) return db;
  db = SQLite.openDatabaseSync('plus-equals.db');
  db.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS events (
      client_id TEXT PRIMARY KEY NOT NULL,
      space_id TEXT NOT NULL,
      seq INTEGER,
      author TEXT,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      quiet INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS events_space_seq ON events (space_id, seq);
  `);
  return db;
}

const fromRow = (r: Row): EventRecord => ({
  clientId: r.client_id,
  spaceId: r.space_id,
  seq: r.seq,
  author: r.author,
  body: r.body,
  createdAt: r.created_at,
  quiet: r.quiet === 1,
});

export const eventStore: EventStore = {
  async list(spaceId) {
    const rows = await database().getAllAsync<Row>(
      'SELECT * FROM events WHERE space_id = ? ORDER BY seq IS NULL, seq, created_at',
      spaceId,
    );
    return rows.map(fromRow);
  },

  async put(records) {
    if (!records.length) return;
    const d = database();
    await d.withTransactionAsync(async () => {
      for (const r of records) {
        await d.runAsync(
          'INSERT OR REPLACE INTO events (client_id, space_id, seq, author, body, created_at, quiet) VALUES (?, ?, ?, ?, ?, ?, ?)',
          r.clientId,
          r.spaceId,
          r.seq,
          r.author,
          r.body,
          r.createdAt,
          r.quiet ? 1 : 0,
        );
      }
    });
  },

  async pending(spaceId) {
    const rows = await database().getAllAsync<Row>(
      'SELECT * FROM events WHERE space_id = ? AND seq IS NULL ORDER BY created_at',
      spaceId,
    );
    return rows.map(fromRow);
  },

  async maxSeq(spaceId) {
    const row = await database().getFirstAsync<{ m: number | null }>('SELECT MAX(seq) AS m FROM events WHERE space_id = ?', spaceId);
    return row?.m ?? 0;
  },

  async clear(spaceId) {
    await database().runAsync('DELETE FROM events WHERE space_id = ?', spaceId);
  },
};
