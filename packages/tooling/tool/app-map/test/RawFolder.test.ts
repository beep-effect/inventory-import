/**
 * A raw destination entered directly or through a symlink must stay outside a worktree.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"

import { makeRawFolder } from "../src/RawFolder.task.ts"

layer(NodeServices.layer)("raw capture folders", (it) => {
  it.effect(
    "refuses worktree and bare repository paths before creating a directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const fixture = yield* fs.makeTempDirectoryScoped()
      const checkout = paths.join(fixture, "checkout")
      const bare = paths.join(fixture, "bare")
      yield* fs.makeDirectory(checkout)
      yield* fs.writeFileString(paths.join(checkout, ".git"), "gitdir: ../administration")
      yield* fs.symlink(checkout, paths.join(fixture, "link"))
      yield* fs.makeDirectory(paths.join(bare, "refs"), { recursive: true })
      yield* fs.makeDirectory(paths.join(bare, "objects"))
      yield* fs.writeFileString(paths.join(bare, "HEAD"), "ref: refs/heads/main")
      for (const root of [checkout, paths.join(fixture, "link"), bare]) {
        const raw = paths.join(root, "new", "raw")
        const failure = yield* Effect.flip(makeRawFolder({ targetDirectory: fixture, raw }))
        expect(failure).toBe("Choose a raw capture folder outside every Git repository.")
        const created = yield* fs.exists(paths.join(root, "new"))
        expect(created).toBe(false)
      }
    }, Effect.scoped)
  )
})
