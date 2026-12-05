/**
 * Check the flags on the descriptor opened by the shared Linux runtime, including read-only access.
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"

layer(NodeServices.layer)("private POSIX read", (it) => {
  it.effect("opens a read-only file with no-follow and nonblocking flags", () =>
    Effect.gen(function* () {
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
      expect(rejected._tag).toBe("Failure")
      const entries = yield* fs.readDirectory("/proc/self/fd")
      const flags = []
      for (const fd of entries) {
        const target = yield* fs.readLink(paths.join("/proc/self/fd", fd)).pipe(
          Effect.catchIf(
            (error) => error.reason._tag === "NotFound",
            () => Effect.succeed("")
          )
        )
        if (target !== name) continue
        const info = yield* fs.readFileString(paths.join("/proc/self/fdinfo", fd))
        const match = /^flags:\s*([0-7]+)$/m.exec(info)
        assertTrue(match?.[1] !== undefined)
        flags.push(parseInt(match[1], 8))
      }
      expect(flags).toHaveLength(1)
      const [opened] = flags
      assertTrue(opened !== undefined)
      // Linux O_ACCMODE, O_NONBLOCK and O_NOFOLLOW on the supported workstation and CI.
      expect(opened & 0o3).toBe(0)
      expect(opened & 0o4000).toBe(0o4000)
      expect(opened & 0o400000).toBe(0o400000)
    }).pipe(Effect.scoped)
  )
})
