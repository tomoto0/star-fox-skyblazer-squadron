import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { validCheckpoint } from '../src/game/checkpoints.js';

export class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function database(uri, { migrate = false } = {}) {
  const db = mysql.createPool({ uri, connectionLimit: 8, queueLimit: 64, connectTimeout: 5000 });
  try {
    if (migrate) {
      const sql = await readFile(new URL('schema.sql', import.meta.url), 'utf8');
      for (const query of sql.split(';')) if (query.trim()) await db.query(query);
      // All orders made before individual fighter sales were for the campaign.
      const [sku]=await db.query("SHOW COLUMNS FROM sky_orders LIKE 'sku'");
      if (!sku.length) await db.query(
        "ALTER TABLE sky_orders ADD COLUMN sku VARCHAR(64) NOT NULL DEFAULT 'skyblazer-full-v1' AFTER pilot");
    }
    await db.query('SELECT id,unlocked,revision FROM sky_pilots LIMIT 0');
    await db.query('SELECT sku FROM sky_orders LIMIT 0');
    return db;
  } catch (error) {
    await db.end();
    throw error;
  }
}

export async function transaction(db, action) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const value = await action(conn);
    await conn.commit();
    return value;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally { conn.release(); }
}

const hash = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
export const SESSION_SECONDS = 30 * 86400;
const freshSalt = () => randomBytes(16).toString('hex');
let hashing = 0;
async function derive(password, salt) {
  if (hashing >= 2) throw new RequestError(429, 'Please wait a moment and try again.');
  hashing++;
  try {
    return await hash(password, salt, 64, { N:131072, r:8, p:1, maxmem:192*1024*1024 });
  } finally { hashing--; }
}

export function sessionKey(req) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)sky_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token && digest(token);
}

export async function identify(db, req) {
  const key = sessionKey(req);
  if (!db || !key) return null;
  const [[pilot]] = await db.execute(
    'SELECT p.id,p.username,p.unlocked,p.checkpoint,p.revision FROM sky_sessions s JOIN sky_pilots p ON p.id=s.pilot WHERE s.digest=? AND s.expires>?',
    [key,Date.now()]);
  if (!pilot) return null;
  if (typeof pilot.checkpoint === 'string') pilot.checkpoint = JSON.parse(pilot.checkpoint);
  pilot.unlocked = !!pilot.unlocked;
  return pilot;
}

export async function signIn(db, req, {username, password}, register) {
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_-]{3,24}$/.test(username) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new RequestError(400,'Use 3–24 letters, digits, underscores or hyphens and a 12–128 character password.');
  }
  const [[existing]] = register ? [[]] : await db.execute(
    'SELECT id,password_hash FROM sky_pilots WHERE username=?',[username]);
  const [salt, stored] = existing?.password_hash.split(':') ?? [freshSalt(), '00'.repeat(64)];
  const result = await derive(password, salt);
  if (!register && (!timingSafeEqual(result,Buffer.from(stored,'hex')) || !existing)) {
    throw new RequestError(401,'Check your username and password.');
  }
  const id = existing?.id ?? randomUUID();
  const token = randomBytes(32).toString('hex');
  await transaction(db, async conn => {
    if (register) {
      try {
        await conn.execute('INSERT INTO sky_pilots (id,username,password_hash) VALUES (?,?,?)',
          [id,username,salt+':'+result.toString('hex')]);
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') throw new RequestError(409,'Choose a different username.');
        throw error;
      }
    }
    const previous = sessionKey(req);
    if (previous) await conn.execute('DELETE FROM sky_sessions WHERE digest=?',[previous]);
    await conn.execute('DELETE FROM sky_sessions WHERE expires<=? LIMIT 50',[Date.now()]);
    await conn.execute('INSERT INTO sky_sessions (digest,pilot,expires) VALUES (?,?,?)',
      [digest(token),id,Date.now()+SESSION_SECONDS*1000]);
  });
  return token;
}

export async function saveProgress(db, pilot, {revision,checkpoint}) {
  if (checkpoint !== null && (!validCheckpoint(checkpoint) || !Number.isSafeInteger(checkpoint.savedAt))) {
    throw new RequestError(400, 'Invalid checkpoint.');
  }
  if (!pilot.unlocked && (checkpoint?.clearedWave > 12 || checkpoint?.mode === 'afterburner')) {
    throw new RequestError(403, 'Full game required.');
  }
  if (checkpoint?.fighter && checkpoint.fighter !== 'skyblazer') {
    const [[row]]=await db.execute('SELECT progress FROM sky_careers WHERE pilot=?',[pilot.id]);
    const progress=typeof row?.progress==='string'? JSON.parse(row.progress) : row?.progress;
    if (!progress?.ships.includes(checkpoint.fighter)) throw new RequestError(403,'Unknown fighter in save.');
  }
  // A stale tab must never resurrect a run after a defeat on another device.
  if (Number.isSafeInteger(revision) && revision === pilot.revision) {
    const [result] = await db.execute(
      'UPDATE sky_pilots SET checkpoint=?, revision=revision+1 WHERE id=? AND revision=?',
      [checkpoint ? JSON.stringify(checkpoint) : null, pilot.id, revision]);
    if (result.affectedRows === 1) return {revision:revision+1};
  }
  throw new RequestError(409, 'Your flight changed on another device. Reload to sync.');
}
