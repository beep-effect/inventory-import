/**
 * Read the running local site's own database, without writing to it. The site has no route that lists every
 * organization or finds an account by its address, so the commands that found organizations on this machine read the
 * file the local D1 provider keeps.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import type { UserId } from "@inventory/kernel/Ids"

import { App } from "../../App.service.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { failed } from "../Auth/TrialSite.task.ts"
import { LocalAccount, LocalOrganization } from "./LocalRoster.schema.ts"

/**
 * Every stored organization, how many changes of its people the model has recorded, and its active members who have
 * an account in the order they joined, which is the order the founding route picks its first admin in.
 *
 * @category constants
 */
export const organizationsQuery = `SELECT o.id, o.name,
  (SELECT count(*) FROM accessProjectionMarker k
    WHERE k.organizationId = o.id AND k.projection = 'MemberRows') AS recorded,
  (SELECT json_group_array(json_object('memberId', j.id, 'name', j.name, 'role', j.role))
    FROM (SELECT m.id, m.name, m.role FROM member m JOIN user u ON u.id = m.userId
      WHERE m.organizationId = o.id AND m.removedAt IS NULL ORDER BY m.createdAt, m.id) j) AS members
FROM organization o ORDER BY o.id`

const accountQuery = "SELECT id FROM user WHERE email = ? COLLATE NOCASE"
const sessionQuery = "SELECT 1 FROM session WHERE token = ?"

type Asked = { readonly file: string; readonly query: string; readonly values: ReadonlyArray<string> }

const rowsOf = ({ file, query, values }: Asked) =>
  Effect.try({
    try: () => {
      using db = new DatabaseSync(file, { readOnly: true })
      return db.prepare(query).all(...values)
    },
    catch: () => failed("The local database could not be read.")
  })

/** The token of the session cookie, which the store keeps without the signature that follows it. */
const sessionToken = (cookies: Cookies.Cookies): O.Option<string> =>
  cookies.pipe(
    Cookies.toRecord,
    R.toEntries,
    A.findFirst(([name]) => Str.endsWith("session_token")(name)),
    O.flatMap(([, value]) => A.head(Str.split(value, "."))),
    O.filter(Str.isNonEmpty)
  )

/**
 * The file of the database behind a running local site. A checkout keeps one file for each stack it ever ran, so the
 * running one is recognised by the session the site has just opened.
 *
 * @category programs
 */
export const localDatabase = Effect.fn("LocalRoster.localDatabase")(function* (
  cookies: Cookies.Cookies
): Effect.fn.Return<string, CommandFailed, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const missing = failed("This checkout holds no database of that local site. Run the command where the site runs.")
  const directory = app.file("..", "..", ".alchemy", "local", "d1", "cloudflare-runtime-D1DatabaseObject")
  const token = yield* cookies.pipe(
    sessionToken,
    Effect.fromOption,
    Effect.mapError(() => missing)
  )
  const names = yield* fs.readDirectory(directory).pipe(Effect.mapError(() => missing))
  const files = A.filter(names, (name) => /^[0-9a-f]{64}\.sqlite$/.test(name))
  for (const name of files) {
    const file = `${directory}/${name}`
    // A file left by an interrupted first start has no session table. It is not the running site's.
    const found = yield* rowsOf({ file, query: sessionQuery, values: [token] }).pipe(Effect.orElseSucceed(() => []))
    if (A.isReadonlyArrayNonEmpty(found)) return file
  }
  return yield* missing
})

/**
 * The organizations a local database stores.
 *
 * @category programs
 */
export const localOrganizations = Effect.fn("LocalRoster.localOrganizations")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<LocalOrganization>, CommandFailed> {
  const rows = yield* rowsOf({ file, query: organizationsQuery, values: [] })
  return yield* LocalOrganization.decodeRows(rows).pipe(
    Effect.mapError(() => failed("The local database holds an organization the command cannot read."))
  )
})

/**
 * The account a person signs in to with `email`.
 *
 * @category programs
 */
export const localAccount = Effect.fn("LocalRoster.localAccount")(function* (input: {
  readonly file: string
  readonly email: string
}): Effect.fn.Return<UserId, CommandFailed> {
  const rows = yield* rowsOf({ file: input.file, query: accountQuery, values: [input.email] })
  const unread = () => failed("The local database holds an account the command cannot read.")
  const accounts = yield* LocalAccount.decodeRows(rows).pipe(Effect.mapError(unread))
  return yield* A.head(accounts).pipe(
    O.map(({ id }) => id),
    Effect.fromOption,
    Effect.mapError(() => failed(`No account on the local site signs in with ${input.email}.`))
  )
})
