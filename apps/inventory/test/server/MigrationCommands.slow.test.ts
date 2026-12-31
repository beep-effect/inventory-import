/**
 * The database commands on a private copy of the declarations and migration history.
 *
 * @packageDocumentation
 */

import { Buffer } from "node:buffer"
import { DatabaseSync } from "node:sqlite"

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as NodeSocketServer from "@effect/platform-node/NodeSocketServer"
import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as NetAddress from "effect/net/NetAddress"
import type * as SocketServer from "effect/socket/SocketServer"

import { App } from "../../cli/src/App.service.ts"
import type { ToolUnstarted } from "../../cli/src/Cli.errors.ts"
import { tableSources } from "../../drizzle.config.ts"

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const workspace = yield* path.fromFileUrl(new URL("../../../../", import.meta.url))
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-migrations-" })
  const inventory = "apps/inventory"
  const sources = yield* fs.glob(tableSources, { root: workspace })
  for (const file of [
    ...sources,
    "packages/access/host/src/internal",
    "packages/catalog/host/src/internal",
    "packages/knowledge/host/src/internal",
    ...A.map(
      [
        "cli/src",
        "src/api/v1",
        "src/api/Founding.contract.ts",
        "src/api/Model.contract.ts",
        "src/build",
        "src/internal/identity.ts",
        // The CLI registers the feed and all journeys before selecting a database command.
        "src/server/ComparisonFeed.config.ts",
        "src/server/ComparisonFeed.data.ts",
        "src/web/Offline/Index.data.ts",
        "src/web/Offline/NextFile.rules.ts",
        "src/web/Offline/SharedWords.data.ts",
        "src/web/Offline/SharedWords.rules.ts",
        "src/web/Offline/Sharing.rules.ts",
        "src/web/Offline/values/OfflineIndex.value.ts",
        "src/web/Offline/values/Handover.value.ts",
        "src/web/Offline/values/Prepared.value.ts",
        "package.json",
        "migrations",
        "drizzle.config.ts"
      ],
      (f) => path.join(inventory, f)
    )
  ]) {
    const copy = path.join(root, file)
    yield* fs.makeDirectory(path.dirname(copy), { recursive: true })
    yield* fs.copy(path.join(workspace, file), copy)
  }
  yield* fs.symlink(path.join(workspace, "node_modules"), path.join(root, "node_modules"))
  const app = yield* Layer.build(App.inFolder(path.join(root, inventory))).pipe(
    Effect.flatMap((ctx) => App.pipe(Effect.provideContext(ctx)))
  )
  const run = (...args: ReadonlyArray<string>) =>
    app.capture({
      command: "bun",
      args: ["cli/src/bin.main.ts", "db", ...args],
      env: R.singleton("XDG_CONFIG_HOME", path.join(root, "config"))
    })
  return { run, app, fs, root, path }
})

layer(Layer.merge(NodeServices.layer, FetchHttpClient.layer), { timeout: "60 seconds" })(
  "local migration commands",
  (it) => {
    it.effect(
      "counts stored violations without changing the database or disclosing its values",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | PlatformError.BadArgument | ToolUnstarted,
        NodeServices.NodeServices | Scope.Scope
      > {
        const { run, fs, app, root, path } = yield* fixture
        const file = path.join(root, "audit.sqlite")
        const names = yield* fs.readDirectory(app.file("migrations"))
        const folders = A.sort(names, Str.Order)
        {
          using db = new DatabaseSync(file)
          // Count rows in the pre-enforcement schema, as the staging and production audits did.
          for (const folder of A.filter(folders, (name) => name < "20261204185712_auth_checks")) {
            const migration = yield* fs.readFileString(app.file("migrations", folder, "migration.sql"))
            db.exec(migration)
          }
          db.exec("ALTER TABLE user ADD COLUMN username TEXT")
          // The sign-in migrations after the username only add columns and tables, so they leave the rows unchecked.
          for (const folder of A.filter(folders, (name) => name > "20261205090436_sign_in_username")) {
            const migration = yield* fs.readFileString(app.file("migrations", folder, "migration.sql"))
            db.exec(migration)
          }
          db.exec(`INSERT INTO rateLimit (rowid, id, key, count, lastRequest) VALUES
            (9007199254740994, 'bad-two', 'private-two', -1, 0),
            (9007199254740993, 'bad-one', 'private-one', -2, 0),
            (1, 'valid', 'private-three', 0, 0);
            INSERT INTO user (rowid, id, name, email, emailVerified, createdAt, updatedAt, username)
            VALUES (7, 'bad id', 'Fixture', 'PRIVATE@example.test', 2, '2026-02-30T12:00:00.000Z', '2026-12-03T12:00:00.000Z', CAST('private-username' AS BLOB));
            INSERT INTO verification (rowid, id, identifier, value, expiresAt, createdAt, updatedAt)
            VALUES (9, 'valid-id', 'private-id', 'private-value', '2026-12-02T12:00:00.000Z',
              '2026-12-03T12:00:00.000Z', '2026-12-03T12:00:00.000Z')`)
        }
        const before = yield* fs.readFile(file)
        const report = yield* run("violations", "--database", file)
        expect(
          report.code,
          `If the audit reports a missing column, add that column to this fixture with ALTER TABLE before running db violations. Keep the enforcement migrations unapplied so the fixture can still store invalid rows.\n${report.stderr}`
        ).toBe(0)
        expect(report.stdout).toContain("rateLimit_count_encoded\t2\t9007199254740993")
        expect(report.stdout).toContain("rateLimit_id_shape\t0\t-")
        for (const name of ["id_shape", "email_lower", "emailVerified_encoded", "createdAt_instant"]) {
          expect(report.stdout).toContain(`user_${name}\t1\t7`)
        }
        expect(report.stdout).toContain("user_updatedAt_instant\t0\t-")
        expect(report.stdout).toContain("user_username_encoded\t1\t7")
        expect(report.stdout).toContain("verification_expiresAt_afterCreation\t1\t9")
        expect(report.stdout).not.toContain("private-")
        const after = yield* fs.readFile(file)
        expect(Buffer.compare(after, before)).toBe(0)
        {
          using incomplete = new DatabaseSync(file)
          incomplete.exec("DROP TABLE rateLimit")
        }
        const refused = yield* run("violations", "--database", file)
        expect(refused.code).toBe(1)
        expect(refused.stderr).toContain("rateLimit")
        expect(refused.stdout).not.toContain("example_rowid")
      })
    )
    it.effect(
      "refuses drift in SQL-only objects, generated columns and migration ancestry",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | PlatformError.BadArgument | ToolUnstarted,
        NodeServices.NodeServices | Scope.Scope
      > {
        const { run, fs, app } = yield* fixture
        const name = "20261203181724_0016_pascal_case_literals"
        const folders = yield* fs.readDirectory(app.file("migrations"))
        const latest = A.last(A.sort(folders, Str.Order))
        const file = app.file("migrations", O.getOrThrow(latest), "migration.sql")
        const original = yield* fs.readFileString(file)
        for (const [addition, reason] of [
          ["DROP TABLE itemRowSearch;", "itemRowSearch"],
          ["DROP TRIGGER itemRow_search_insert;", "itemRow_search_insert"],
          ["CREATE TRIGGER unexpected AFTER INSERT ON itemRow BEGIN SELECT 1; END;", "unexpected"],
          ["ALTER TABLE user ADD COLUMN lowerName AS (lower(name)) VIRTUAL;", "user.columns"],
          ["ALTER TABLE user ADD COLUMN lowerName AS (lower(name)) STORED;", "user.columns"],
          ["PRAGMA foreign_keys = OFF;", "--custom"]
        ]) {
          yield* fs.writeFileString(file, original + "\n" + addition)
          const result = yield* run("make-migrations", "--check")
          expect(result.stderr, addition).toContain(reason)
          expect(result.code).toBe(1)
        }
        yield* fs.writeFileString(file, original)
        const fkFile = app.file("migrations", "20261205011753_rest_checks", "migration.sql")
        const fk = yield* fs.readFileString(fkFile)
        yield* fs.writeFileString(fkFile, Str.replace("CASCADE DEFERRABLE INITIALLY DEFERRED", "CASCADE")(fk))
        expect((yield* run("make-migrations", "--check")).stderr).toContain("DEFERRABLE INITIALLY DEFERRED")
        yield* fs.writeFileString(fkFile, fk)
        const snapshot = app.file("migrations", name, "snapshot.json")
        const json = yield* fs.readFileString(snapshot)
        yield* fs.writeFileString(
          snapshot,
          Str.replace("98070c8c-8504-4d5c-a6e8-ecb47e49a9ac", "ffffffff-ffff-4fff-8fff-ffffffffffff")(json)
        )
        expect((yield* run("make-migrations", "--check")).stderr).toContain("parent")
      })
    )
    it.effect(
      "discovers new hosts, diagnoses invalid declarations and snapshots a hand-written rename",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | PlatformError.BadArgument | ToolUnstarted,
        NodeServices.NodeServices | Scope.Scope
      > {
        const { run, fs, app, path, root } = yield* fixture
        const directory = path.join(root, "packages/review/host/src/nested")
        yield* fs.makeDirectory(directory, { recursive: true })
        const extra = path.join(directory, "Probe.table.ts")
        yield* fs.writeFileString(
          extra,
          'import {sqliteTable,text} from "drizzle-orm/sqlite-core"; export const probe = sqliteTable("probe",{id:text("id")})'
        )
        expect((yield* run("make-migrations", "--check")).stderr).toContain("Give probe.id a named check")
        yield* fs.writeFileString(
          extra,
          'import {sql} from "drizzle-orm"; import {check,sqliteTable,text} from "drizzle-orm/sqlite-core"; export const probe = sqliteTable("probe",{id:text("id")},()=>[check("probe_id",sql`id IS NOT NULL`)])'
        )
        expect((yield* run("make-migrations", "--check")).stderr).toContain("Name the check probe_id of probe")
        yield* fs.remove(extra)
        const user = path.join(root, "packages/access/host/src/User.table.ts")
        const source = yield* fs.readFileString(user)
        yield* fs.writeFileString(user, Str.replace('image: text("image")', 'image: text("name")')(source))
        const invalid = yield* run("make-migrations", "--name", "invalid")
        expect(invalid.code).toBe(1)
        expect(invalid.stderr).toContain("name")
        yield* fs.writeFileString(user, Str.replace('image: text("image")', 'photo: text("photo")')(source))
        const rows = path.join(root, "packages/access/host/src/internal/authRows.ts")
        const rowSource = yield* fs.readFileString(rows)
        yield* fs.writeFileString(rows, Str.replaceAll("image:", "photo:")(rowSource))
        const rename = yield* run("make-migrations", "--name", "rename_photo")
        expect(rename.stderr).toContain("--name rename_photo --custom")
        const custom = yield* run("make-migrations", "--name", "rename_photo", "--custom")
        expect(custom.code, custom.stderr).toBe(0)
        const folders = yield* fs.readDirectory(app.file("migrations"))
        const [folder] = A.filter(folders, Str.endsWith("_rename_photo"))
        assertDefined(folder)
        yield* fs.writeFileString(
          app.file("migrations", folder, "migration.sql"),
          "ALTER TABLE user RENAME COLUMN image TO photo;"
        )
        const checked = yield* run("make-migrations", "--check")
        expect(checked.code, checked.stderr).toBe(0)
      })
    )
    it.effect(
      "requires a name, accepts a named no-change generate and checks drift without adding a migration",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | PlatformError.BadArgument | ToolUnstarted,
        NodeServices.NodeServices | Scope.Scope
      > {
        const { run, fs, app, path, root } = yield* fixture
        const names = yield* fs.readDirectory(app.file("migrations"))
        const snapshotFile = app.file("migrations", "20261201022556_0014_import_batch_rows", "snapshot.json")
        const baseline = yield* fs.readFileString(snapshotFile)
        const missing = yield* run("make-migrations")
        expect(missing.code).toBe(1)
        expect(missing.stderr).toContain("Give the migration a name")
        const generated = yield* run("make-migrations", "--name", "unchanged")
        expect(generated.code, generated.stderr).toBe(0)
        expect(generated.stdout).toContain("match the migration snapshot")
        const checked = yield* run("make-migrations", "--check")
        expect(checked.code, checked.stderr).toBe(0)
        const file = path.join(root, "packages/access/host/src/User.table.ts")
        const text = yield* fs.readFileString(file)
        yield* fs.writeFileString(file, Str.replace('name: text("name").notNull()', 'name: text("name")')(text))
        const changed = yield* run("make-migrations", "--check")
        expect(changed.code).toBe(1)
        expect(changed.stderr).toContain("user")
        expect(changed.stderr).toContain("notNull")
        yield* fs.writeFileString(file, text)
        const migration = app.file("migrations", O.getOrThrow(A.last(A.sort(names, Str.Order))), "migration.sql")
        const sql = yield* fs.readFileString(migration)
        yield* fs.writeFileString(migration, sql + '\nALTER TABLE "user" ADD COLUMN unexpected TEXT;\n')
        const drift = yield* run("make-migrations", "--check")
        expect(drift.code).toBe(1)
        expect(drift.stderr).toContain("user.columns")
        expect(drift.stderr).toContain("unexpected")
        const unchanged = yield* fs.readFileString(snapshotFile)
        expect(unchanged).toBe(baseline)
        const afterCheck = yield* fs.readDirectory(app.file("migrations"))
        expect(afterCheck).toEqual(names)
        const custom = yield* run("make-migrations", "--name", "manual", "--custom")
        expect(custom.code, custom.stderr).toBe(0)
        const afterCustom = yield* fs.readDirectory(app.file("migrations"))
        expect(A.length(afterCustom)).toBe(names.length + 1)
      })
    )
    it.effect(
      "starts Studio on the loopback address for the selected SQLite file",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | PlatformError.PlatformError
        | PlatformError.BadArgument
        | ToolUnstarted
        | SocketServer.SocketServerError
        | HttpClientError.HttpClientError,
        NodeServices.NodeServices | Scope.Scope | HttpClient.HttpClient
      > {
        const { app, fs, root, path } = yield* fixture
        const directory = app.file("../../.alchemy/local/d1/cloudflare-runtime-D1DatabaseObject")
        const port = yield* NodeSocketServer.make({ port: 0, host: "127.0.0.1" }).pipe(
          Effect.map((socket) => (NetAddress.isInetAddress(socket.address) ? socket.address.port : 0)),
          Effect.scoped
        )
        yield* fs.makeDirectory(directory, { recursive: true })
        yield* fs.writeFileString(path.join(directory, "inventory.sqlite"), "")
        yield* fs.writeFileString(path.join(directory, "metadata.sqlite"), "")
        const server = yield* app.running({
          command: "bun",
          args: ["cli/src/bin.main.ts", "db", "studio", "--target", "dev"],
          env: { XDG_CONFIG_HOME: path.join(root, "config"), INVENTORY_STUDIO_PORT: String(port) }
        })
        const address = yield* server.said.pipe(
          Stream.splitLines,
          Stream.filter(Str.includes("Studio is running at")),
          Stream.runHead
        )
        expect(address).toEqual(O.some(`Studio is running at http://127.0.0.1:${port}`))
        const response = yield* HttpClientRequest.post(`http://127.0.0.1:${port}/`).pipe(
          HttpClientRequest.bodyText('{"type":"init"}', "application/json"),
          HttpClient.execute
        )
        expect(response.status).toBe(200)
      })
    )
    it.effect(
      "refuses each missing local SQLite file and identifies the target directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | PlatformError.BadArgument | ToolUnstarted,
        NodeServices.NodeServices | Scope.Scope
      > {
        const { run } = yield* fixture
        for (const [target, folder] of [
          ["dev", ".alchemy/local/d1"],
          ["vite", ".wrangler/state/v3/d1"]
        ] as const) {
          const result = yield* run("studio", "--target", target)
          expect(result.code).toBe(1)
          expect(result.stderr).toContain(folder)
          expect(result.stderr).toContain("found 0")
        }
      })
    )
  }
)
