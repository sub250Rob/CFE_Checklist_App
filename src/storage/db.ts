export type SqlValue = string | number | null;

/** The few database operations the store needs. Each throws if it fails. */
export interface Db {
  /** Runs SQL that takes no values and returns nothing. */
  exec(sql: string): void;
  run(sql: string, values: SqlValue[]): void;
  all<Row>(sql: string): Row[];
  /** Everything in `work` is stored, or none of it if something in it throws. */
  transaction(work: () => void): void;
}
