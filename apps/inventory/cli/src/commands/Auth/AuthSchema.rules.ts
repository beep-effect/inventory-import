/**
 * What `auth schema` prints from Better Auth's plan of what the migrations still lack: "nothing missing", or a header
 * with the count of changes, each unsafe change and each problem as a comment, and the SQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"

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

/** What `auth schema --store postgres` found: Better Auth's plan on the migrated database, and the Drizzle side. */
export interface PostgresPlan {
  /** Better Auth's plan against every PostgreSQL migration applied, with the PostgreSQL composition. */
  readonly betterAuth: AuthPlan
  /** Each `table.column` Better Auth reads that the Drizzle declarations (TrialSchema.config.ts) do not declare. */
  readonly undeclared: ReadonlyArray<string>
  /** The statements the Drizzle declarations need beyond the latest migration's snapshot. */
  readonly drift: ReadonlyArray<string>
}

/**
 * The line when the PostgreSQL migrations and declarations hold everything.
 *
 * @category constants
 */
export const postgresNothingMissing =
  "Better Auth schema (PostgreSQL): nothing missing. The migrations and the Drizzle declarations have every table and column the PostgreSQL composition needs."

/**
 * Each `table.column` of `wanted` (Better Auth's tables, each with its columns) that `declared` lacks, in order.
 *
 * @category getters
 */
export const undeclaredColumns = (input: {
  readonly wanted: Readonly<Record<string, ReadonlyArray<string>>>
  readonly declared: ReadonlyArray<string>
}): ReadonlyArray<string> =>
  A.filter(
    A.flatMap(R.toEntries(input.wanted), ([table, columns]) => A.map(columns, (column) => `${table}.${column}`)),
    (column) => !A.contains(input.declared, column)
  )

/**
 * The lines `auth schema --store postgres` prints, in order: what the Drizzle declarations lack, the statements the
 * next migration needs, then Better Auth's own plan.
 *
 * @category getters
 */
export const postgresSchemaLines = (plan: PostgresPlan): ReadonlyArray<string> =>
  postgresMissing(plan)
    ? [
        ...A.map(
          plan.undeclared,
          (column) => `-- NOT DECLARED: ${column}. Better Auth reads it; add it to TrialSchema.config.ts.`
        ),
        ...(A.isReadonlyArrayNonEmpty(plan.drift)
          ? [
              `-- The Drizzle declarations need ${A.length(plan.drift)} statement(s) beyond the latest PostgreSQL snapshot. Review and add a migration.`,
              ...plan.drift
            ]
          : []),
        ...A.map(plan.betterAuth.schemaProblems, (problem) => `-- PostgreSQL schema problem: ${problem}`),
        ...plan.betterAuth.unsafeChanges,
        ...(plan.betterAuth.missing > 0 ? [plan.betterAuth.sql] : [])
      ]
    : [postgresNothingMissing]

/**
 * Whether anything is missing on PostgreSQL: a column Better Auth reads that is not declared, a declaration with no
 * migration, or a table or column the migrations do not make.
 *
 * @category getters
 */
export const postgresMissing = (plan: PostgresPlan): boolean =>
  A.isReadonlyArrayNonEmpty(plan.undeclared) ||
  A.isReadonlyArrayNonEmpty(plan.drift) ||
  A.isReadonlyArrayNonEmpty(plan.betterAuth.schemaProblems) ||
  A.isReadonlyArrayNonEmpty(plan.betterAuth.unsafeChanges) ||
  plan.betterAuth.missing > 0
