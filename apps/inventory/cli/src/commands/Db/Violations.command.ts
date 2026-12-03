/**
 * Count stored rows that would refuse a CHECK before any migration is proposed.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Result from "effect/Result"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { accessViolationRules } from "@inventory/access-host/ViolationRules"
import { catalogViolationRules } from "@inventory/catalog-host/ViolationRules"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

/** The database is opened read-only. Each count and example sees the same read transaction. */
const count = Effect.fn("db.violations")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<string>, CommandFailed> {
  const rules = yield* Effect.fromResult(Result.all([...accessViolationRules(), ...catalogViolationRules()])).pipe(
    Effect.mapError((message) => CommandFailed.make({ message }))
  )
  return yield* Effect.try({
    try: () => {
      using db = new DatabaseSync(file, { readOnly: true })
      db.exec("PRAGMA query_only = ON; BEGIN")
      return A.map(rules, ({ table, name, predicate }) => {
        const row = db
          .prepare(
            `SELECT CAST(count(*) AS TEXT) AS total, CAST(min(rowid) AS TEXT) AS example FROM "${table}" WHERE NOT (${predicate})`
          )
          .get()
        return `${name}\t${row?.["total"]}\t${row?.["example"] ?? "-"}`
      })
    },
    catch: (cause) => CommandFailed.make({ message: `Could not count database violations: ${Formatter.format(cause)}` })
  })
})

/**
 * Print one count and one example rowid per predicate without printing any stored field.
 *
 * @category commands
 */
export const violationsCommand = Command.make(
  "violations",
  {
    database: Flag.File("database", { mustExist: true }).pipe(
      Flag.withDescription("Path to an existing local SQLite database or restored staging export")
    )
  },
  ({ database }) =>
    count(database).pipe(
      Effect.flatMap((lines) => Console.log(A.join(["rule\tviolations\texample_rowid", ...lines], "\n")))
    )
).pipe(
  Command.withDescription(
    "Count every proposed table check on a read-only SQLite database and show one failing rowid."
  ),
  example({ words: "--database inventory.sqlite", does: "Counts violations in a local copy" })
)
