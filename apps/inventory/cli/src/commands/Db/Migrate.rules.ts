/**
 * What `db migrate` decides from what wrangler said and from what `.dev.vars` holds: how many migrations were
 * applied, whether the database was made by an earlier set of migrations, and the text `.dev.vars` gets when it has no
 * development secret yet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * The seeds, applied after the migrations: the two test organizations and their people, then sign-in accounts for
 * them (`db accounts` writes the second).
 *
 * @category constants
 */
export const seedFiles: ReadonlyArray<string> = ["seeds/organizations.sql", "seeds/accounts.sql"]

/**
 * How many migrations wrangler applied. It marks each applied file with ✅, and also says "✅ No migrations to
 * apply!" when there is nothing to do.
 *
 * @example
 * appliedCount("✅ No migrations to apply!") // 0
 * appliedCount("│ 0001_init.sql │ ✅ │\n│ 0002_more.sql │ ✅ │") // 2
 *
 * @category rules
 */
export const appliedCount = (stdout: string): number =>
  /No migrations to apply/.test(stdout) ? 0 : A.length(Str.split("✅")(stdout)) - 1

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
 * @example
 * withSecret({ current: "", secret: "abc" })
 * // some("# Written by `bun run dev` for local sign-in.\nBETTER_AUTH_SECRET=abc\n")
 * withSecret({ current: "BETTER_AUTH_SECRET=kept\n", secret: "abc" }) // none
 *
 * @category rules
 */
export const withSecret = (file: { readonly current: string; readonly secret: string }): O.Option<string> => {
  const { current, secret } = file
  if (hasSecret.test(current)) return O.none()
  const line = `BETTER_AUTH_SECRET=${secret}`
  if (blankSecret.test(current)) return O.some(Str.replace(blankSecret, line)(current))
  const gap = Str.isEmpty(current) || Str.endsWith("\n")(current) ? "" : "\n"
  return O.some(`${current}${gap}# Written by \`bun run dev\` for local sign-in.\n${line}\n`)
}
