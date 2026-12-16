/**
 * Check the flags on the descriptor opened by the shared Linux runtime, including read-only access.
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"

layer(NodeServices.layer)("private POSIX read", (it) => {
  it.effect(
    "opens a read-only file with no-follow and nonblocking flags",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const dir = yield* fs.makeTempDirectoryScoped()
      const name = paths.join(dir, "record")
      yield* fs.writeFileString(name, "ok", { mode: 0o400 })
      const file = yield* NodeFileSystem.openReadOnlyNoFollow(name)
      const stat = yield* file.stat
      expect(stat.type).toBe("File")
      const link = paths.join(dir, "alias")
      yield* fs.symlink(name, link)
      const rejected = yield* Effect.result(NodeFileSystem.openReadOnlyNoFollow(link))
      expect(Result.match(rejected, { onFailure: () => "refused", onSuccess: () => "opened" })).toBe("refused")
      const entries = yield* fs.readDirectory("/proc/self/fd")
      // The flags of each descriptor open on the record, read from its fdinfo line.
      const opened = yield* Effect.forEach(
        entries,
        (fd) =>
          fs.readLink(paths.join("/proc/self/fd", fd)).pipe(
            Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed("")),
            Effect.flatMap((target) =>
              target === name
                ? fs
                    .readFileString(paths.join("/proc/self/fdinfo", fd))
                    .pipe(
                      Effect.map((info) =>
                        O.map(O.fromUndefinedOr(/^flags:\s*([0-7]+)$/m.exec(info)?.[1]), (octal) => parseInt(octal, 8))
                      )
                    )
                : Effect.succeedNone
            )
          ),
        { concurrency: 1 }
      )
      // Linux O_ACCMODE, O_NONBLOCK and O_NOFOLLOW on the supported workstation and CI.
      expect(A.map(A.getSomes(opened), (flags) => [flags & 0o3, flags & 0o4000, flags & 0o400000])).toEqual([
        [0, 0o4000, 0o400000]
      ])
    })
  )
})
