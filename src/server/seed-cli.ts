import 'dotenv/config';
import { getDb, getDbPath, seedDatabase } from './db.ts';

const db = getDb();
seedDatabase(db, true);
console.log(`Seeded AI Invoice Generator database at: ${getDbPath()}`);
