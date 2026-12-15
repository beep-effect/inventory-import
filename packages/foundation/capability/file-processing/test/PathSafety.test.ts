/**
 * Path-safety writes on the native filesystem: atomic promotion, temporary cleanup, refused symlink escapes and a
 * pinned canonical root.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import { PathSafetyError, PathSafetyViolationReason } from "@beep/file-processing/PathSafety/PathSafety"
import {
  resolvePathWithinCanonicalRoot,
  writeFileWithinCanonicalRootAtomically,
  writeFileWithinRootAtomically
} from "@beep/file-processing/PathSafety/PathSafetyService"
import { currentHostPlatform } from "@beep/utils/HostProcess"

type TestError = PathSafetyError | PlatformError.PlatformError | string

type TestServices = FileSystem.FileSystem | Path.Path | Scope.Scope

const PathSafetyTestLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)
const payload = new TextEncoder().encode("safe payload")

const cleanupFailure = (): PlatformError.PlatformError =>
  PlatformError.badArgument({
    module: "FileSystem",
    method: "remove",
    description: "simulated temporary-directory cleanup failure"
  })

const failingRemove = (input: {
  readonly fs: FileSystem.FileSystem
  readonly attempts: Ref.Ref<number>
  readonly failure: PlatformError.PlatformError
}): FileSystem.FileSystem =>
  Struct.assign(input.fs, {
    remove: () => Ref.update(input.attempts, Num.increment).pipe(Effect.andThen(Effect.fail(input.failure)))
  })

it.layer(PathSafetyTestLayer)("@beep/file-processing PathSafety — native filesystem", (it) => {
  it.effect(
    "writes nested bytes atomically and removes temporary artifacts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const target = yield* writeFileWithinRootAtomically({
        root,
        candidate: "nested/report.bin",
        bytes: payload
      })

      strictEqual(target, path.join(root, "nested", "report.bin"))
      const written = yield* fs.readFile(target)
      strictEqual(new TextDecoder().decode(written), "safe payload")
      const siblings = yield* fs.readDirectory(path.dirname(target))
      deepStrictEqual(siblings, ["report.bin"])
      yield* Effect.flip(fs.readLink(target))
      const info = yield* fs.stat(target)
      strictEqual(info.mode & 0o777, 0o600)
    })
  )

  it.effect(
    "rejects the root itself before the first mutating filesystem operation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const makeDirectoryCalls = yield* Ref.make(0)
      const instrumentedFileSystem: FileSystem.FileSystem = Struct.assign(fs, {
        makeDirectory: (target: string, options?: Parameters<FileSystem.FileSystem["makeDirectory"]>[1]) =>
          Ref.update(makeDirectoryCalls, Num.increment).pipe(Effect.andThen(fs.makeDirectory(target, options)))
      })

      yield* Effect.flip(
        writeFileWithinRootAtomically({ root, candidate: ".", bytes: payload }).pipe(
          Effect.provideService(FileSystem.FileSystem, instrumentedFileSystem)
        )
      )

      const calls = yield* Ref.get(makeDirectoryCalls)
      strictEqual(calls, 0)
      const entries = yield* fs.readDirectory(root)
      deepStrictEqual(entries, [])
    })
  )

  it.effect(
    "refuses a pre-positioned temporary payload symlink even if the temporary directory is compromised",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const outsideRoot = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-outside-" })
      const outsideVictim = path.join(outsideRoot, "victim.bin")
      const compromisedTemporaryDirectory = path.join(root, ".result.bin.tmp-compromised")

      yield* fs.writeFileString(outsideVictim, "unchanged")
      yield* fs.makeDirectory(compromisedTemporaryDirectory)
      yield* fs.symlink(outsideVictim, path.join(compromisedTemporaryDirectory, "payload"))

      const compromisedFileSystem: FileSystem.FileSystem = Struct.assign(fs, {
        makeTempDirectory: () => Effect.succeed(compromisedTemporaryDirectory)
      })
      yield* Effect.flip(
        writeFileWithinRootAtomically({ root, candidate: "result.bin", bytes: payload }).pipe(
          Effect.provideService(FileSystem.FileSystem, compromisedFileSystem)
        )
      )

      const victim = yield* fs.readFileString(outsideVictim)
      strictEqual(victim, "unchanged")
      const targetExists = yield* fs.exists(path.join(root, "result.bin"))
      assertFalse(targetExists)
      const temporaryExists = yield* fs.exists(compromisedTemporaryDirectory)
      assertFalse(temporaryExists)
    })
  )

  it.effect(
    "removes the temporary directory when promotion fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      yield* fs.makeDirectory(path.join(root, "blocked"))

      yield* Effect.flip(writeFileWithinRootAtomically({ root, candidate: "blocked", bytes: payload }))

      const entries = yield* fs.readDirectory(root)
      deepStrictEqual(entries, ["blocked"])
    })
  )

  it.effect(
    "keeps the committed target successful when post-rename cleanup fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const cleanupAttempts = yield* Ref.make(0)
      const failingCleanupFileSystem = failingRemove({ fs, attempts: cleanupAttempts, failure: cleanupFailure() })

      const target = yield* writeFileWithinRootAtomically({
        root,
        candidate: "result.bin",
        bytes: payload
      }).pipe(Effect.provideService(FileSystem.FileSystem, failingCleanupFileSystem))

      strictEqual(target, path.join(root, "result.bin"))
      const attempts = yield* Ref.get(cleanupAttempts)
      strictEqual(attempts, 1)
      const written = yield* fs.readFileString(target)
      strictEqual(written, "safe payload")
    })
  )

  it.effect(
    "surfaces cleanup failure when promotion has not committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const cleanupAttempts = yield* Ref.make(0)
      const failure = cleanupFailure()
      const failingCleanupFileSystem = failingRemove({ fs, attempts: cleanupAttempts, failure })
      const blocked = path.join(root, "blocked")

      yield* fs.makeDirectory(blocked)
      const error = yield* writeFileWithinRootAtomically({
        root,
        candidate: "blocked",
        bytes: payload
      }).pipe(Effect.provideService(FileSystem.FileSystem, failingCleanupFileSystem), Effect.flip)

      strictEqual(error, failure)
      const attempts = yield* Ref.get(cleanupAttempts)
      strictEqual(attempts, 1)
      const info = yield* fs.stat(blocked)
      strictEqual(info.type, "Directory")
    })
  )

  it.effect(
    "keeps an already-canonical authority root pinned across a lexical root symlink swap",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const sandbox = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const configuredRoot = path.join(sandbox, "workspace")
      const movedRoot = path.join(sandbox, "workspace-moved")
      const outsideRoot = path.join(sandbox, "outside")
      const outsideVictim = path.join(outsideRoot, "victim.bin")
      yield* fs.makeDirectory(configuredRoot)
      yield* fs.makeDirectory(outsideRoot)
      yield* fs.writeFileString(outsideVictim, "unchanged")
      const canonicalRoot = yield* fs.realPath(configuredRoot)

      yield* fs.rename(configuredRoot, movedRoot)
      yield* fs.symlink(outsideRoot, configuredRoot)

      yield* Effect.flip(resolvePathWithinCanonicalRoot({ canonicalRoot, candidate: "victim.bin" }))
      yield* Effect.flip(
        writeFileWithinCanonicalRootAtomically({ canonicalRoot, candidate: "victim.bin", bytes: payload })
      )

      const victim = yield* fs.readFileString(outsideVictim)
      strictEqual(victim, "unchanged")
      const linkTarget = yield* fs.readLink(configuredRoot)
      strictEqual(linkTarget, outsideRoot)
    })
  )

  it.effect(
    "rejects a non-absolute canonical authority root before resolving or writing a candidate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const resolveError = yield* resolvePathWithinCanonicalRoot({
        canonicalRoot: "relative-root",
        candidate: "victim.bin"
      }).pipe(Effect.flip)
      const writeError = yield* writeFileWithinCanonicalRootAtomically({
        canonicalRoot: "relative-root",
        candidate: "victim.bin",
        bytes: payload
      }).pipe(Effect.flip)

      assertTrue(PathSafetyViolationReason.is.CanonicalRootNotAbsolute(resolveError.reason))
      assertTrue(
        S.is(PathSafetyError)(writeError) && PathSafetyViolationReason.is.CanonicalRootNotAbsolute(writeError.reason)
      )
    })
  )

  it.effect.skipIf(Eq.equals(currentHostPlatform, "win32"))(
    "POSIX only: rejects a symlink escape through an outside sibling containing a literal backslash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TestError, TestServices> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      strictEqual(path.sep, "/")

      const sandbox = yield* fs.makeTempDirectoryScoped({ prefix: "beep-path-safety-" })
      const root = path.join(sandbox, "workspace")
      const outsideRoot = path.join(sandbox, "workspace\\evil")
      const outsideVictim = path.join(outsideRoot, "victim.bin")
      const link = path.join(root, "linked.bin")
      yield* fs.makeDirectory(root)
      yield* fs.makeDirectory(outsideRoot)
      yield* fs.writeFileString(outsideVictim, "unchanged")
      yield* fs.symlink(outsideVictim, link)
      const canonicalRoot = yield* fs.realPath(root)

      yield* Effect.flip(resolvePathWithinCanonicalRoot({ canonicalRoot, candidate: "linked.bin" }))
      yield* Effect.flip(
        writeFileWithinCanonicalRootAtomically({ canonicalRoot, candidate: "linked.bin", bytes: payload })
      )

      const victim = yield* fs.readFileString(outsideVictim)
      strictEqual(victim, "unchanged")
      const linkTarget = yield* fs.readLink(link)
      strictEqual(linkTarget, outsideVictim)
    })
  )
})
