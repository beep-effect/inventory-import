/**
 * Staging's store move end to end, without a provider: a D1 stand-in built from the app's migrations and the local
 * fixture for a seeded roster plus one row of each kind of value, copied into a real PostgreSQL migrated as the integration stage's branch
 * is, then read back from both. A second copy and a row changed after the copy are each refused, and nothing printed
 * holds an email, a token or a password hash.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"
import * as TestConsole from "effect/testing/TestConsole"

import type { TemporaryPostgresFailure } from "@beep/postgres/TemporaryPostgres"
import { temporaryPostgres } from "@beep/postgres/TemporaryPostgres"

import { CommandFailed } from "../src/Cli.errors.ts"
import { compareStores, copyStore } from "../src/commands/Auth/AuthStoreCopy.task.ts"
import type { D1Read } from "../src/commands/Auth/AuthStores.service.ts"
import { AuthStores, authStoresOver } from "../src/commands/Auth/AuthStores.service.ts"

const at = "2026-12-01T10:00:00.000Z"

// One row of each kind the copy converts: moments, booleans as numbers, JSON as text, a bigint, a null reference.
const extra = `
INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, ipAddress, userId, activeOrganizationId)
VALUES ('ses_dana', '2026-12-31T00:00:00.000Z', 'tok-private-dana', '${at}', '${at}', '203.0.113.9', 'usr_dana', 'org_prairie'),
       ('ses_tom', '2026-12-31T00:00:00.000Z', 'tok-private-tom', '${at}', '${at}', NULL, 'usr_tom', NULL);
INSERT INTO "oauthClient" (id, clientId, redirectUris, disabled, skipConsent, userId, metadata, createdAt)
VALUES ('cli_one', 'client_one', '["https://app.example/callback"]', 0, 1, 'usr_dana', '{"b":1,"a":[true]}', '${at}'),
       ('cli_null', 'client_null', '["https://app.example/callback"]', 0, 1, 'usr_dana', NULL, '${at}'),
       ('cli_json_null', 'client_json_null', '["https://app.example/callback"]', 0, 1, 'usr_dana', 'null', '${at}'),
       ('cli_json_string', 'client_json_string', '["https://app.example/callback"]', 0, 1, 'usr_dana', '"123"', '${at}');
INSERT INTO "oauthRefreshToken" (id, token, clientId, sessionId, userId, expiresAt, createdAt, scopes)
VALUES ('rft_one', 'refresh-private', 'client_one', 'ses_dana', 'usr_dana', '2026-12-31T00:00:00.000Z', '${at}', '["items:read"]');
INSERT INTO "rateLimit" (id, key, count, lastRequest) VALUES ('rl_one', '203.0.113.9/sign-in', 3, 1764583200000);
INSERT INTO "apikey" (id, configId, referenceId, key, enabled, createdAt, updatedAt)
VALUES ('key_one', 'organization', 'org_prairie', 'hashed-private-key', 1, '${at}', '${at}');
INSERT INTO "verification" (id, identifier, value, expiresAt, createdAt, updatedAt)
VALUES ('ver_one', 'sign-in-otp-dana@example-works.test', 'otp-private', '2026-12-01T10:05:00.000Z', '${at}', '${at}');
`

const failed = () => CommandFailed.make({ message: "The D1 stand-in refused a read." })

/** The local fixture stands in for an already linked roster in the database being copied. */
const d1StandIn = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const app = path.resolve(import.meta.dirname, "../..")
  const db = yield* Effect.acquireRelease(
    Effect.sync(() => new DatabaseSync(":memory:")),
    (db) => Effect.sync(() => db.close())
  )
  const entries = yield* fs.readDirectory(path.join(app, "migrations"))
  const folders = A.sort(
    A.filter(entries, (name) => /^\d{14}_.+$/.test(name)),
    Order.String
  )
  const files = [
    ...A.map(folders, (folder) => path.join(app, "migrations", folder, "migration.sql")),
    path.join(app, "seeds", "organizations.sql"),
    path.join(app, "seeds", "accounts.sql"),
    path.join(app, "seeds", "local-memberships.sql")
  ]
  yield* Effect.forEach(files, (file) => Effect.map(fs.readFileString(file), (sql) => db.exec(sql)), {
    concurrency: 1,
    discard: true
  })
  db.exec(extra)
  const read: D1Read = ({ sql, params }) =>
    Effect.try({ try: (): ReadonlyArray<unknown> => db.prepare(sql).all(...params), catch: failed })
  return { db, read }
})

/** A temporary PostgreSQL with every authentication migration the integration branch receives. */
const migratedPostgres = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = path.resolve(import.meta.dirname, "../../../../packages/infra/auth-integration/postgres")
  const pool = yield* temporaryPostgres
  const entries = yield* fs.readDirectory(folder)
  const folders = A.sort(
    A.filter(entries, (name) => /^\d{14}_.+$/.test(name)),
    Order.String
  )
  yield* Effect.forEach(
    folders,
    (name) =>
      fs
        .readFileString(path.join(folder, name, "migration.sql"))
        .pipe(Effect.flatMap((sql) => Effect.promise(() => pool.query(sql)))),
    { concurrency: 1, discard: true }
  )
  return pool
})

layer(Layer.mergeAll(NodeServices.layer, TestConsole.layer, Digest.layerWebCrypto), { timeout: "180 seconds" })(
  "staging's authentication store move",
  (it) => {
    it.effect(
      "a local restart preserves reassigned and removed memberships and a second Northline id is never linked",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const { db } = yield* d1StandIn
        db.exec(`
            UPDATE member SET userId = NULL, removedAt = '${at}' WHERE id = 'mem_marcus';
            UPDATE member SET userId = 'usr_tom' WHERE id = 'mem_priya';
            UPDATE member SET id = 'mem_other_dana', role = 'editor' WHERE id = 'mem_dana_northline';
          `)
        const linked = db.prepare("SELECT id, role, userId FROM member WHERE userId IS NOT NULL ORDER BY id")
        const before = linked.all()
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        for (const file of ["organizations.sql", "accounts.sql", "local-memberships.sql"]) {
          const statements = yield* fs.readFileString(path.resolve(import.meta.dirname, "../../seeds", file))
          db.exec(statements)
        }
        expect(linked.all()).toEqual(before)
        expect(db.prepare("SELECT userId FROM member WHERE id = 'mem_marcus'").get()).toEqual({ userId: null })
      }, Effect.scoped)
    )

    it.effect(
      "copies staging's seeded D1 into an empty PostgreSQL, reads the same back and refuses a second copy",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<
          void,
          CommandFailed | PlatformError.PlatformError | TemporaryPostgresFailure,
          FileSystem.FileSystem | Path.Path | Scope.Scope | Digest.Digest
        > {
          const { db, read } = yield* d1StandIn
          const pool = yield* migratedPostgres
          const stores = authStoresOver({ d1: read, pool })
          const withStores = Effect.provideService(AuthStores, stores)

          yield* withStores(copyStore)
          const logged = yield* TestConsole.logLines
          const lines = A.map(logged, String)
          expect(lines).toContain("Copied 28 rows of 23 tables from D1 into PostgreSQL in one transaction.")
          expect(O.getOrElse(A.last(lines), () => "")).toMatch(/^Same in both stores: 23 tables, 28 rows/)
          expect(lines).toContain("PostgreSQL member id mem_dana org_prairie usr_dana")
          expect(lines).toContain("PostgreSQL session id ses_tom usr_tom -")
          expect(lines).toContain("PostgreSQL oauthRefreshToken id rft_one client_one ses_dana usr_dana")
          // Ids, counts and digests only: no email, token, password hash, address or key.
          expect(A.join(lines, "\n")).not.toMatch(
            /@|tok-private|refresh-private|otp-private|hashed-private|203\.0\.113/
          )

          // The values arrived as PostgreSQL's own types, keeping SQL NULL, JSON null and JSON string distinct.
          const client = yield* Effect.promise(() =>
            pool.query<{ readonly disabled: boolean; readonly redirectUris: unknown; readonly lastRequest: string }>(
              `SELECT c.disabled, c."redirectUris", r."lastRequest" FROM "oauthClient" c, "rateLimit" r WHERE c.id = 'cli_one'`
            )
          )
          expect(client.rows).toEqual([
            { disabled: false, redirectUris: ["https://app.example/callback"], lastRequest: "1764583200000" }
          ])
          const metadataKinds = yield* Effect.promise(() =>
            pool.query<{ readonly id: string; readonly is_sql_null: boolean; readonly json_text: string | null }>(
              `SELECT id, metadata IS NULL AS is_sql_null, metadata::text AS json_text FROM "oauthClient" WHERE id IN ('cli_null', 'cli_json_null', 'cli_json_string') ORDER BY id`
            )
          )
          expect(metadataKinds.rows).toEqual([
            { id: "cli_json_null", is_sql_null: false, json_text: "null" },
            { id: "cli_json_string", is_sql_null: false, json_text: '"123"' },
            { id: "cli_null", is_sql_null: true, json_text: null }
          ])

          const again = yield* withStores(copyStore).pipe(Effect.flip, Effect.orDie)
          expect(again.message).toMatch(
            /^PostgreSQL already holds rows in user, organization, member, account, session/
          )

          // A sign-in on D1 after the copy: the readback sees it and refuses.
          db.exec(
            `INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, userId) VALUES ('ses_late', '2026-12-31T00:00:00.000Z', 'tok-late', '${at}', '${at}', 'usr_priya')`
          )
          const late = yield* withStores(compareStores).pipe(Effect.flip, Effect.orDie)
          expect(late).toBeInstanceOf(CommandFailed)
          const errors = yield* TestConsole.errorLines
          expect(A.map(errors, String)).toContain("session: D1 holds 3 rows, PostgreSQL 2.")
        },
        Effect.scoped,
        Effect.orDie
      )
    )
  }
)
