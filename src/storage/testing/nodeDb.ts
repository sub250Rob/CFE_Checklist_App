import { DatabaseSync } from 'node:sqlite';

import type { Db } from '../db';

/** A real SQLite database for tests, using the one built into Node. */
export function openNodeDb(path: string): Db & { close(): void } {
  const db = new DatabaseSync(path);
  return {
    exec: (sql) => db.exec(sql),
    run: (sql, values) => void db.prepare(sql).run(...values),
    all: <Row>(sql: string) => db.prepare(sql).all() as Row[],
    transaction(work) {
      db.exec('BEGIN');
      try {
        work();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}
