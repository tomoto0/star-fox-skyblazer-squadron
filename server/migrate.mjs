import { database } from './store.mjs';
if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL before migration.');
const db = await database(process.env.DATABASE_URL, { migrate:true });
await db.end();
console.log('Skyblazer tables ready.');
