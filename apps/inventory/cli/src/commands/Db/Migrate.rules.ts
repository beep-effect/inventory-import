/**
 * What `db migrate` decides from what wrangler said and from what `.dev.vars` holds: the local ledger's twin rows, which
 * name each re-housed migration both by its folder and by its old flat file, how many migrations were applied, whether
 * the database was made by an earlier set of migrations, and the text `.dev.vars` gets when it has no development
 * secret yet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

/**
 * The fourteen migrations that need both flat-file and folder ledger rows. Each folder name starts with the
 * original file's UTC commit time in fourteen digits. Migrations created directly in folders need only one row.
 *
 * **Details**
 *
 * decision: db-migrate-adds-the-missing-twin-of-each-ledger-row
 *
 * @category constants
 */
export const rehousedFolders: ReadonlyArray<string> = [
  "20261118191225_0001_init",
  "20261120112313_0002_column_moves",
  "20261120131349_0003_match_take_backs",
  "20261122053306_0004_write_lists",
  "20261122072713_0005_decision_revision",
  "20261122081730_0006_take_backs_kept_from",
  "20261122103203_0007_decision_last_saved",
  "20261123060612_0008_item_checks",
  "20261129210828_0009_activity_reference",
  "20261130030346_0010_draft_rows",
  "20261130033003_0011_item_rows",
  "20261130044507_0012_confirm_plans",
  "20261130070638_0013_confirm_plan_expiry",
  "20261201022556_0014_import_batch_rows"
]

/**
 * The name wrangler's ledger gave a re-housed migration when it was a flat file: the folder's name after its time.
 *
 * **Details**
 *
 * The folder `20261118191225_0001_init` was the flat file `0001_init.sql`.
 *
 * @category rules
 */
export const flatName = (folder: string): string => `${Str.slice(15)(folder)}.sql`

/**
 * The name wrangler's ledger gives a migration in a folder: its path under `migrations/`.
 *
 * **Details**
 *
 * The folder `20261118191225_0001_init` names its migration by the folder followed by `migration.sql`.
 *
 * @category rules
 */
export const folderName = (folder: string): string => `${folder}/migration.sql`

const quoted = (text: string) => `'${Str.replaceAll("'", "''")(text)}'`

/**
 * The statement that makes the local ledger name each re-housed migration both ways: beside a row under its flat name
 * it adds one under its folder's path, and beside a row under its folder's path one under its flat name, each with the
 * applied time of the row it twins, and gives back each row it added. wrangler passes over a row that names no file, so
 * the configuration from before the re-housing (flat files) and the one after (folders) then both find each migration
 * applied, whichever name it was applied under. `db migrate` runs it before wrangler applies anything (a ledger made
 * before the re-housing gets its folder rows, so 0001 is not run again) and after (a migration just applied under its
 * folder gets its flat row). One statement, so all of it or none is written. It adds a row only where its twin is
 * there and it is not, so a half-done ledger is completed and a second run adds nothing; it renames and deletes
 * nothing.
 *
 * @category constants
 */
export const ledgerTwinRows = A.join(
  [
    `WITH pair(flat, folder) AS (VALUES ${A.join(
      A.map(rehousedFolders, (folder) => `(${quoted(flatName(folder))}, ${quoted(folderName(folder))})`),
      ", "
    )}),`,
    "twin(name, applied_at, source_id) AS (SELECT CASE ledger.name WHEN pair.flat THEN pair.folder ELSE pair.flat END,",
    "ledger.applied_at, ledger.id FROM pair JOIN d1_migrations AS ledger ON ledger.name IN (pair.flat, pair.folder))",
    "INSERT INTO d1_migrations (name, applied_at) SELECT twin.name, twin.applied_at FROM twin",
    "WHERE twin.name NOT IN (SELECT name FROM d1_migrations) ORDER BY twin.source_id RETURNING name"
  ],
  " "
)

/** What `wrangler d1 execute --json` prints: the rows each statement gave back, or the error that stopped it. */
const ExecuteAnswer = S.fromJsonString(
  S.Union([
    S.Array(
      S.Struct({
        results: S.Array(S.Unknown.annotateKey({ description: "One row the statement gave back" })).pipe(
          S.annotateKey({ description: "The rows the statement gave back" })
        )
      }).annotateKey({ description: "One statement's answer" })
    ).annotateKey({ description: "Each statement's answer, in order" }),
    S.Struct({
      error: S.Struct({
        text: S.String.pipe(S.annotateKey({ description: "What D1 said, ending with SQLite's code" }))
      }).pipe(S.annotateKey({ description: "The error that stopped the statements" }))
    }).annotateKey({ description: "The error wrangler printed in place of an answer" })
  ])
).pipe(withStatics((schema) => ({ decodeOption: S.decodeOption(schema) })))

/** What D1 says of the statement on a database with no ledger yet: one wrangler has never migrated. */
const noLedger = /no such table: d1_migrations/

/**
 * How many ledger rows the twin statement added, from what wrangler printed: none on a database with no ledger yet, and
 * nothing when wrangler refused for another reason or printed what is not its answer.
 *
 * **Details**
 *
 * One row in wrangler's `results` gives some 1. Its error "no such table: d1_migrations" gives some 0, since a
 * database with no ledger has nothing to twin. Any other error, such as "database is locked", gives none.
 *
 * @category rules
 */
export const addedRows = (stdout: string): O.Option<number> =>
  O.flatMap(ExecuteAnswer.decodeOption(stdout), (answer) =>
    "error" in answer
      ? noLedger.test(answer.error.text)
        ? O.some(0)
        : O.none()
      : O.some(A.length(A.flatMap(answer, (statement) => statement.results)))
  )

/**
 * The line `db migrate` prints when it added ledger rows; it prints none when it added nothing.
 *
 * @category rules
 */
export const addedSentence = (added: number): string =>
  `Local database: ${added} migration(s) recorded under their other name as well (folder or old flat file), so ` +
  "a checkout from before or after the re-housing runs none again."

/**
 * The seeds, applied after the migrations: the two test organizations and their people, then sign-in accounts for
 * them (`db accounts` writes the second), then links for local development without a seed operator.
 *
 * @category constants
 */
export const seedFiles: ReadonlyArray<string> = [
  "seeds/organizations.sql",
  "seeds/accounts.sql",
  "seeds/local-memberships.sql"
]

/**
 * How many migrations wrangler applied: the names it marked with ✅, each once. It prints its table again after each
 * migration, every one applied so far marked again, and says "✅ No migrations to apply!" when there is nothing to do.
 *
 * **Details**
 *
 * "No migrations to apply" counts 0. Two tables that mark `0001_init.sql` twice and `0002_more.sql` once count 2,
 * since a name marked again is the same migration.
 *
 * @category rules
 */
export const appliedCount = (stdout: string): number =>
  /No migrations to apply/.test(stdout)
    ? 0
    : A.length(
        A.dedupe(
          A.filterMap(
            Str.split("\n")(stdout),
            Filter.fromPredicateOption((line) =>
              Str.includes("✅")(line) ? O.map(A.get(Str.split("│")(line), 1), Str.trim) : O.none()
            )
          )
        )
      )

/**
 * The line `db migrate` prints after the migrations.
 *
 * @category rules
 */
export const appliedSentence = (applied: number): string =>
  applied > 0 ? `Local database: applied ${applied} migration(s).` : "Local database: up to date."

/**
 * Whether wrangler refused because a table it would make already exists: a database made by an earlier set of
 * migrations, which cannot be brought forward.
 *
 * @category rules
 */
export const madeByEarlierMigrations = (output: string): boolean => /already exists/i.test(output)

/**
 * What to do about a database made by an earlier set of migrations, after wrangler's own words.
 *
 * @category constants
 */
export const earlierMigrationsHint =
  "\nThis local database was made by an earlier version of migrations/. Run `bun run db:reset` once to start " +
  "again with an empty one (your local imports and records are deleted), then start the app again.\n"

/**
 * The line printed once the seeds are applied.
 *
 * @category constants
 */
export const seededSentence = 'Local database: test accounts ready (README.md, "Signing in").'

/**
 * The line printed when a development secret was written.
 *
 * @category constants
 */
export const secretSentence = "Sign-in: wrote a development BETTER_AUTH_SECRET into .dev.vars (git-ignored)."

const hasSecret = /^\s*BETTER_AUTH_SECRET\s*=\s*\S/m
const blankSecret = /^\s*BETTER_AUTH_SECRET\s*=\s*$/m

/**
 * The text `.dev.vars` gets with a development secret, or none when it already has a `BETTER_AUTH_SECRET` with a
 * value. Only that one line is looked for and changed: an empty `BETTER_AUTH_SECRET=` is filled in, and otherwise
 * the line is added at the end with a comment, after a line break when the file does not end with one.
 *
 * **Details**
 *
 * An empty file gets the comment line and `BETTER_AUTH_SECRET=abc` for the secret `abc`. A file that already says
 * `BETTER_AUTH_SECRET=kept` gives none, so a secret the person set is never replaced.
 *
 * @category rules
 */
export const withSecret = (file: {
  readonly current: string
  readonly secret: Redacted.Redacted<string>
}): O.Option<string> => {
  const { current, secret } = file
  if (hasSecret.test(current)) return O.none()
  const line = "BETTER_AUTH_SECRET=" + Redacted.value(secret)
  if (blankSecret.test(current)) return O.some(Str.replace(blankSecret, line)(current))
  const gap = Str.isEmpty(current) || Str.endsWith("\n")(current) ? "" : "\n"
  return O.some(`${current}${gap}# Written by \`bun run dev\` for local sign-in.\n${line}\n`)
}
