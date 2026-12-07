// Live updates over one WebSocket per device.
//
// Client -> server: {t:'auth', token} first, then
//   {t:'sub'|'unsub', space}   new events and member changes in a space
//   {t:'unread'}               a nudge whenever any of the caller's spaces changes
//   {t:'join'|'leave', topic}  presence channel (topic is derived from the space key)
//   {t:'typing', topic, on}
// Server -> client: {t:'ready'}, {t:'events'|'members', space}, {t:'unread'},
//   {t:'presence', topic, online}, {t:'typing', topic, on}, {t:'error', code}
import type { WebSocket } from '@fastify/websocket';
import type { Sessions } from './accounts.ts';
import type { Db } from './db.ts';
import { isUuid } from './blobs.ts';
import { isMember, memberIds } from './spaces.ts';

const AUTH_TIMEOUT_MS = 10_000;
const PING_MS = 30_000;
const MAX_MESSAGE_BYTES = 2048;
const MAX_SUBS = 50;
const MAX_TOPICS = 20;
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 60;
const TOPIC = /^p:[0-9a-f]{40}$/;

type Conn = {
  socket: WebSocket;
  userId: string | null;
  spaces: Set<string>;
  topics: Set<string>;
  unread: boolean;
  alive: boolean;
  windowStart: number;
  count: number;
};

export class LiveHub {
  private readonly conns = new Set<Conn>();
  private readonly topics = new Map<string, Set<Conn>>();
  private readonly db: Db;
  private readonly sessions: Sessions;
  private readonly pinger: ReturnType<typeof setInterval>;

  constructor(db: Db, sessions: Sessions) {
    this.db = db;
    this.sessions = sessions;
    this.pinger = setInterval(() => this.ping(), PING_MS);
    this.pinger.unref();
  }

  attach(socket: WebSocket) {
    const conn: Conn = {
      socket,
      userId: null,
      spaces: new Set(),
      topics: new Set(),
      unread: false,
      alive: true,
      windowStart: Date.now(),
      count: 0,
    };
    this.conns.add(conn);
    const authTimer = setTimeout(() => conn.userId || socket.close(4001, 'auth'), AUTH_TIMEOUT_MS);
    socket.on('pong', () => (conn.alive = true));
    socket.on('message', (raw, isBinary) => {
      this.handle(conn, raw as Buffer, isBinary).catch(() => this.send(conn, { t: 'error', code: 'server' }));
    });
    socket.on('close', () => {
      clearTimeout(authTimer);
      this.drop(conn);
    });
  }

  close() {
    clearInterval(this.pinger);
    for (const conn of this.conns) conn.socket.terminate();
  }

  /** New events in a space: tell its members' open screens and badges. */
  async eventsAdded(spaceId: string) {
    const members = new Set(await memberIds(this.db, spaceId));
    for (const conn of this.conns) {
      if (!conn.userId || !members.has(conn.userId)) continue;
      if (conn.spaces.has(spaceId)) this.send(conn, { t: 'events', space: spaceId });
      if (conn.unread) this.send(conn, { t: 'unread' });
    }
  }

  /** Someone joined or left. People who are no longer members hear nothing more. */
  async membersChanged(spaceId: string) {
    const members = new Set(await memberIds(this.db, spaceId));
    for (const conn of this.conns) {
      if (!conn.spaces.has(spaceId)) continue;
      if (conn.userId && members.has(conn.userId)) this.send(conn, { t: 'members', space: spaceId });
      else conn.spaces.delete(spaceId);
    }
  }

  private send(conn: Conn, msg: object) {
    if (conn.socket.readyState === conn.socket.OPEN) conn.socket.send(JSON.stringify(msg));
  }

  private ping() {
    for (const conn of this.conns) {
      if (!conn.alive) {
        conn.socket.terminate();
        continue;
      }
      conn.alive = false;
      conn.socket.ping();
    }
  }

  private drop(conn: Conn) {
    this.conns.delete(conn);
    for (const topic of conn.topics) this.leaveTopic(conn, topic);
  }

  private overLimit(conn: Conn): boolean {
    const now = Date.now();
    if (now - conn.windowStart > RATE_WINDOW_MS) {
      conn.windowStart = now;
      conn.count = 0;
    }
    return ++conn.count > RATE_MAX;
  }

  private async handle(conn: Conn, raw: Buffer, isBinary: boolean) {
    if (isBinary || raw.length > MAX_MESSAGE_BYTES || this.overLimit(conn)) {
      conn.socket.close(4008, 'policy');
      return;
    }
    let msg: { t?: unknown; token?: unknown; space?: unknown; topic?: unknown; on?: unknown };
    try {
      msg = JSON.parse(raw.toString('utf8'));
    } catch {
      conn.socket.close(4008, 'policy');
      return;
    }

    if (msg.t === 'auth') {
      const userId = typeof msg.token === 'string' ? this.sessions.verify(msg.token) : null;
      if (!userId) {
        conn.socket.close(4001, 'auth');
        return;
      }
      conn.userId = userId;
      this.send(conn, { t: 'ready' });
      return;
    }
    if (!conn.userId) {
      conn.socket.close(4001, 'auth');
      return;
    }

    const space = typeof msg.space === 'string' && isUuid(msg.space) ? msg.space : null;
    const topic = typeof msg.topic === 'string' && TOPIC.test(msg.topic) ? msg.topic : null;

    switch (msg.t) {
      case 'sub':
        if (!space || conn.spaces.size >= MAX_SUBS) return;
        if (await isMember(this.db, space, conn.userId)) conn.spaces.add(space);
        else this.send(conn, { t: 'error', code: '42501', space });
        return;
      case 'unsub':
        if (space) conn.spaces.delete(space);
        return;
      case 'unread':
        conn.unread = true;
        return;
      case 'join':
        if (topic && !conn.topics.has(topic) && conn.topics.size < MAX_TOPICS) this.joinTopic(conn, topic);
        return;
      case 'leave':
        if (topic) this.leaveTopic(conn, topic);
        return;
      case 'typing':
        if (!topic || !conn.topics.has(topic)) return;
        for (const other of this.topics.get(topic) ?? []) {
          if (other.userId !== conn.userId) this.send(other, { t: 'typing', topic, on: msg.on === true });
        }
        return;
    }
  }

  private joinTopic(conn: Conn, topic: string) {
    conn.topics.add(topic);
    let set = this.topics.get(topic);
    if (!set) this.topics.set(topic, (set = new Set()));
    set.add(conn);
    this.announce(topic);
  }

  private leaveTopic(conn: Conn, topic: string) {
    conn.topics.delete(topic);
    const set = this.topics.get(topic);
    if (!set) return;
    set.delete(conn);
    if (set.size) this.announce(topic);
    else this.topics.delete(topic);
  }

  /** Tells everyone on a topic whether someone other than themselves is there. */
  private announce(topic: string) {
    const set = this.topics.get(topic);
    if (!set) return;
    for (const conn of set) {
      const online = [...set].some((other) => other.userId !== conn.userId);
      this.send(conn, { t: 'presence', topic, online });
    }
  }
}
