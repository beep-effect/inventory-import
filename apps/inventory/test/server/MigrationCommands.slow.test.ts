/**
 * The database commands on a private copy of the declarations and migration history.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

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
    ...A.map(["cli/src", "src/build", "package.json", "migrations", "drizzle.config.ts"], (f) =>
      path.join(inventory, f)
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
      env: { XDG_CONFIG_HOME: path.join(root, "config") }
    })
  return { run, app, fs, root, path }
})

layer(NodeServices.layer, { timeout: "60 seconds" })("local migration commands", (it) => {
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
      const migration = app.file("migrations", "20261201022556_0014_import_batch_rows", "migration.sql")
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
      PlatformError.PlatformError | PlatformError.BadArgument | ToolUnstarted,
      NodeServices.NodeServices | Scope.Scope
    > {
      const { app, fs, root, path } = yield* fixture
      const directory = app.file(".wrangler/state/v3/d1/miniflare-D1DatabaseObject")
      yield* fs.makeDirectory(directory, { recursive: true })
      yield* fs.writeFileString(path.join(directory, "inventory.sqlite"), "")
      const server = yield* app.running({
        command: "bun",
        args: ["cli/src/bin.main.ts", "db", "studio", "--target", "vite"],
        env: { XDG_CONFIG_HOME: path.join(root, "config"), INVENTORY_LOCAL_STATE: app.file(".wrangler/state") }
      })
      const address = yield* server.said.pipe(
        Stream.splitLines,
        Stream.filter(Str.includes("Studio is running at")),
        Stream.runHead
      )
      expect(address).toEqual(O.some("Studio is running at http://127.0.0.1:4983"))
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
})
