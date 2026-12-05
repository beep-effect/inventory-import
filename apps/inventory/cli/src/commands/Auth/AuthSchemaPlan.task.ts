/**
 * Compare the selected Better Auth options with the database migration plan.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"

import type { BetterAuthOptions } from "better-auth"
import { getMigrations } from "better-auth/db/migration"

import { CommandFailed } from "../../Cli.errors.ts"
import type { AuthPlan } from "./AuthSchema.rules.ts"

/** Better Auth's migration plan for a migrated database and its configured plugins. */
export const planAuthSchema = Effect.fn("auth.planSchema")(function* (
  options: BetterAuthOptions
): Effect.fn.Return<AuthPlan, CommandFailed> {
  const failed = (cause: unknown) =>
    CommandFailed.make({ message: `Better Auth could not plan its migrations: ${Formatter.format(cause)}` })
  const plan = yield* Effect.tryPromise({ try: () => getMigrations(options, { throwOnUnsafe: false }), catch: failed })
  const sql = yield* Effect.tryPromise({ try: () => plan.compileMigrations(), catch: failed })
  return {
    missing: A.length(plan.toBeCreated) + A.length(plan.toBeAdded) + A.length(plan.toBeAddedIndexes),
    unsafeChanges: plan.unsafeChanges,
    schemaProblems: plan.schemaProblems,
    sql
  }
})
