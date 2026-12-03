/**
 * What `auth schema` prints from Better Auth's plan of what the migrations still lack: "nothing missing", or a header
 * with the count of changes, each unsafe change and each problem as a comment, and the SQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

/** The parts of Better Auth's migration plan the sentences read. */
export interface AuthPlan {
  /** Tables, columns and indexes to add: their number is the count of changes. */
  readonly missing: number
  /** Changes Better Auth will not write itself: a required column on a table that already has rows. */
  readonly unsafeChanges: ReadonlyArray<string>
  /** What the existing tables have that the configuration does not expect. */
  readonly schemaProblems: ReadonlyArray<string>
  /** The SQL of the changes, compiled. */
  readonly sql: string
}

/**
 * The line when the migrations hold everything.
 *
 * @category constants
 */
export const nothingMissing =
  "Better Auth schema: nothing missing. migrations/ has every table and column the config needs."

/**
 * The lines `auth schema` prints, in order.
 *
 * @example
 * authSchemaLines({ missing: 0, unsafeChanges: [], schemaProblems: [], sql: "" }) // [nothingMissing]
 *
 * @category rules
 */
export const authSchemaLines = (plan: AuthPlan): ReadonlyArray<string> =>
  plan.missing === 0
    ? [nothingMissing]
    : [
        `-- Better Auth needs ${plan.missing} change(s). Review, then save as the next migrations/<timestamp>_<name>/migration.sql.`,
        ...A.map(plan.unsafeChanges, (change) => `-- UNSAFE, write by hand: ${change}`),
        ...A.map(plan.schemaProblems, (problem) => `-- PROBLEM: ${problem}`),
        plan.sql
      ]

/**
 * Whether `--check` fails: it was asked for and something is missing.
 *
 * @category rules
 */
export const checkFails = (input: { readonly check: boolean; readonly plan: AuthPlan }): boolean =>
  input.check && input.plan.missing > 0
