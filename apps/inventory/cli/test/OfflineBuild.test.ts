/**
 * What the private copy of the app holds when its build starts. The build itself is refused, so nothing is bundled.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { App } from "../src/App.service.ts"
import { builtBefore, builtOffline } from "../src/commands/Journey/OfflineBuild.task.ts"
import { built, planted } from "./support/folder.ts"

const refused = PlatformError.systemError({ _tag: "NotFound", module: "ChildProcess", method: "spawn" })

const tree = {
  "apps/inventory/src/web.main.tsx": "",
  "apps/inventory/public/robots.txt": "",
  "apps/inventory/index.html": "",
  "apps/inventory/cloudflare.config.ts": "",
  "apps/inventory/vite.config.ts": "",
  "apps/inventory/package.json": "{}",
  "apps/inventory/tsconfig.json": "{}",
  "apps/inventory/cli/tsconfig.json": "{}",
  "packages/catalog/local/package.json": "{}",
  "packages/catalog/local/src/Database.main.ts": "the worker",
  "packages/catalog/local/src/internal/migrations.ts": "the shipped versions",
  "packages/catalog/local/test/BrowserUpgrade.ts": "the other versions",
  "packages/catalog/local/test/BrowserBefore.ts": "the versions before",
  "node_modules/vite/bin/vite.js": ""
}

/** The database package as the copy would bundle it, and how the build was asked for. */
interface Copied {
  readonly args: ReadonlyArray<string>
  readonly database: O.Option<{ readonly versions: string; readonly shipped: string }>
}

const copiedFor = Effect.fnUntraced(function* (
  building: typeof builtBefore
): Effect.fn.Return<O.Option<Copied>, never, FileSystem.FileSystem | NodeServices.NodeServices | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-build-" }).pipe(Effect.orDie)
  yield* planted({ root, tree })
  const seen = MutableRef.make(O.none<Copied>())
  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command): Effect.fn.Return<never, PlatformError.PlatformError> {
      if (command._tag !== "StandardCommand") return yield* refused
      const source = `${command.options.cwd}/node_modules/@inventory/catalog-local/src`
      const database = yield* Effect.all(
        {
          versions: fs.readFileString(`${source}/internal/migrations.ts`),
          shipped: fs.readFileString(`${source}/src/internal/migrations.ts`)
        },
        { concurrency: 1 }
      ).pipe(Effect.option)
      MutableRef.set(seen, O.some({ args: A.map(A.drop(command.args, 1), String), database }))
      return yield* refused
    })
  )
  yield* building.pipe(
    Effect.flip,
    built(App.inFolder(`${root}/apps/inventory`)),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.orDie
  )
  return MutableRef.get(seen)
})

// Breaks when the copy leaves the migrations as they are, or puts them where the fixture does not import them from.
it.effect(
  "gives the ordinary build a database with other versions where they are asked for",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const found = yield* copiedFor(builtOffline({ otherVersions: true })).pipe(built(NodeServices.layer))
    expect(found).toEqual(
      O.some({
        args: ["build"],
        database: O.some({ versions: "the other versions", shipped: "the shipped versions" })
      })
    )
  })
)

// Breaks when the older app is built with the newest migration, so that nothing is upgraded in the journey.
it.effect(
  "gives the app of the version before a database without the newest migration",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const found = yield* copiedFor(builtBefore).pipe(built(NodeServices.layer))
    expect(found).toEqual(
      O.some({
        args: ["build"],
        database: O.some({ versions: "the versions before", shipped: "the shipped versions" })
      })
    )
  })
)

// Breaks when every copy gets the fixture, so that a journey or a measurement no longer runs what is shipped.
it.effect(
  "leaves the database as it is shipped otherwise",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const found = yield* copiedFor(builtOffline({ otherVersions: false })).pipe(built(NodeServices.layer))
    expect(found).toEqual(O.some({ args: ["build"], database: O.none() }))
  })
)
