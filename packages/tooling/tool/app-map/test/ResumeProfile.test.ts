/**
 * A run resumes the browser profile an earlier run of the same target left, without its lock files.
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

import { resumeProfile } from "../src/OwnedBrowser.task.ts"

layer(NodeServices.layer)("a resumed profile", (it) => {
  it.effect(
    "copies the earlier run's profile into the new run and leaves its lock files behind",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const raw = yield* fs.makeTempDirectoryScoped()
      const earlier = paths.join(raw, "run-Earlier1", "profile")
      yield* fs.makeDirectory(paths.join(earlier, "Default"), { recursive: true })
      yield* fs.writeFileString(paths.join(earlier, "Default", "Cookies"), "cookies")
      yield* fs.writeFileString(paths.join(earlier, "DevToolsActivePort"), "9222")
      yield* fs.symlink("host-1", paths.join(earlier, "SingletonLock"))
      const directory = paths.join(raw, "run-Later2")
      yield* fs.makeDirectory(directory)
      yield* resumeProfile({ run: "run-Earlier1", directory })
      const copied = yield* fs.readFileString(paths.join(directory, "profile", "Default", "Cookies"))
      expect(copied).toBe("cookies")
      const left = yield* Effect.forEach(
        ["SingletonLock", "DevToolsActivePort"],
        (name) => fs.exists(paths.join(directory, "profile", name)),
        { concurrency: 1 }
      )
      expect(left).toEqual([false, false])
    }, Effect.scoped)
  )

  it.effect(
    "refuses a name that is not a run folder, and a run that left no profile",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const raw = yield* fs.makeTempDirectoryScoped()
      const directory = paths.join(raw, "run-Later2")
      yield* fs.makeDirectory(directory)
      const outside = yield* Effect.flip(resumeProfile({ run: "../elsewhere", directory }).pipe(Effect.as("resumed")))
      expect(outside).toBe("Name an earlier run of this target by its folder, such as run-AbC123.")
      const missing = yield* Effect.flip(resumeProfile({ run: "run-Missing3", directory }).pipe(Effect.as("resumed")))
      expect(missing).toBe("That run left no browser profile to resume.")
    }, Effect.scoped)
  )
})
