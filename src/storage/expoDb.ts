import { openDatabaseSync } from 'expo-sqlite';

import type { Db } from './db';

/** The phone's database. The only file that uses expo-sqlite. */
export function openExpoDb(name: string): Db {
  const db = openDatabaseSync(name);
  // WAL keeps writes quick. FULL flushes each one, so a dead battery loses nothing.
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, values) => void db.runSync(sql, values),
    all: <Row>(sql: string) => db.getAllSync<Row>(sql),
    transaction: (work) => db.withTransactionSync(work),
  };
}
