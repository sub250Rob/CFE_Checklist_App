import type { SQLiteBindValue } from 'expo-sqlite';

import { openExpoDb } from '../expoDb';

// Stands in for the phone's database with Node's, using the same function names as expo-sqlite.
jest.mock('expo-sqlite', () => {
  const { openNodeDb } = jest.requireActual('../testing/nodeDb');
  return {
    openDatabaseSync: () => {
      const db = openNodeDb(':memory:');
      return {
        execSync: db.exec,
        runSync: (sql: string, values: SQLiteBindValue[]) => db.run(sql, values),
        getAllSync: db.all,
        withTransactionSync: db.transaction,
      };
    },
  };
});

test('runs, reads back, and undoes a transaction that fails', () => {
  const db = openExpoDb('test.db');
  db.exec('CREATE TABLE t (v TEXT)');
  db.run('INSERT INTO t (v) VALUES (?)', ['kept']);
  expect(() =>
    db.transaction(() => {
      db.run('INSERT INTO t (v) VALUES (?)', ['undone']);
      throw new Error('stop');
    }),
  ).toThrow('stop');
  expect(db.all<{ v: string }>('SELECT v FROM t').map((row) => row.v)).toEqual(['kept']);
});

test('each write is flushed to storage, so a dead battery loses nothing', () => {
  expect(openExpoDb('test.db').all('PRAGMA synchronous')).toEqual([expect.objectContaining({ synchronous: 2 })]);
});
