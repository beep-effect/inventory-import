/**
 * A translator never overwrites a concurrent save and keeps originals reachable when publication stops.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { CommandFailed } from "../../cli/src/Cli.errors.ts"
import { publishTranslations } from "../../cli/src/commands/I18n/Publish.task.ts"

const fixture = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly root: string; readonly first: string; readonly second: string },
  PlatformError.PlatformError,
  NodeServices.NodeServices | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "i18n-publish-test-" })
  const first = path.join(root, "first.ts")
  const second = path.join(root, "second.ts")
  yield* fs.writeFileString(first, "original first")
  yield* fs.writeFileString(second, "original second")
  return { root, first, second }
})

const editsFor = ({ first, second }: { readonly first: string; readonly second: string }) => ({
  files: [
    { path: first, original: "original first", translated: "translated first" },
    { path: second, original: "original second", translated: "translated second" }
  ],
  sources: []
})

layer(NodeServices.layer)("catalog publication", (it) => {
  it.effect(
    "preserves an editor's atomic replacement after preflight",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const files = yield* fixture()
      const editor = path.join(files.root, "editor.tmp")
      const input = editsFor(files)
      const interruptedRename: FileSystem.FileSystem["rename"] = (from: string, to: string) =>
        from === files.first
          ? fs
              .writeFileString(editor, "editor save")
              .pipe(Effect.andThen(fs.rename(editor, files.first)), Effect.andThen(fs.rename(from, to)))
          : fs.rename(from, to)
      const failure = yield* publishTranslations(input).pipe(
        Effect.provideService(FileSystem.FileSystem, { ...fs, rename: interruptedRename }),
        Effect.flip,
        Effect.orDie
      )
      expect(failure.message).toContain("source changed")
      const live = yield* fs.readFileString(files.first)
      const other = yield* fs.readFileString(files.second)
      const dir = yield* fs.readDirectory(files.root)
      expect([live, other]).toEqual(["editor save", "original second"])
      expect(dir).toHaveLength(2)
    })
  )

  it.effect(
    "leaves a late editor creation in place and retains its displaced predecessor for recovery",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const files = yield* fixture()
      const racedLink: FileSystem.FileSystem["link"] = (from: string, to: string) =>
        to === files.first && path.basename(from) === "translated"
          ? fs.writeFileString(to, "late editor save", { flag: "wx" }).pipe(Effect.andThen(fs.link(from, to)))
          : fs.link(from, to)
      const failure = yield* publishTranslations(editsFor(files)).pipe(
        Effect.provideService(FileSystem.FileSystem, { ...fs, link: racedLink }),
        Effect.flip,
        Effect.orDie
      )
      const names = yield* fs.readDirectory(files.root)
      const directory = yield* A.findFirst(names, Str.startsWith(".i18n-fill-first.ts-")).pipe(
        Effect.fromOption,
        Effect.orDie
      )
      const recovery = path.join(files.root, directory, "original")
      const saved = yield* fs.readFileString(recovery)
      const live = yield* fs.readFileString(files.first)
      expect([live, saved]).toEqual(["late editor save", "original first"])
      expect(failure.message).toContain(path.join(directory, "original"))
    })
  )

  it.effect(
    "retains a later write through an original file handle opened before capture",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CommandFailed | PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const files = yield* fixture()
      const editor = yield* fs.open(files.first, { flag: "r+" })
      const lateLink: FileSystem.FileSystem["link"] = (from: string, to: string) =>
        to === files.first && path.basename(from) === "translated"
          ? fs
              .link(from, to)
              .pipe(
                Effect.andThen(editor.truncate()),
                Effect.andThen(editor.writeAll(new TextEncoder().encode("saved through old handle")))
              )
          : fs.link(from, to)
      yield* publishTranslations(editsFor(files)).pipe(
        Effect.provideService(FileSystem.FileSystem, { ...fs, link: lateLink })
      )
      const names = yield* fs.readDirectory(files.root)
      const directory = yield* A.findFirst(names, Str.startsWith(".i18n-fill-first.ts-")).pipe(
        Effect.fromOption,
        Effect.orDie
      )
      const recovery = path.join(files.root, directory)
      const contents = yield* fs.readDirectory(recovery)
      const saved = yield* fs.readFileString(path.join(recovery, "original"))
      const live = yield* fs.readFileString(files.first)
      expect(contents).toEqual(["original"])
      expect([live, saved]).toEqual(["translated first", "saved through old handle"])
    })
  )

  it.effect(
    "never publishes a candidate when writing its bytes fails partway",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const files = yield* fixture()
      const failedWrite: FileSystem.FileSystem["writeFileString"] = (path, text, options) =>
        Str.endsWith("/translated")(path)
          ? fs
              .writeFileString(path, "partial", options)
              .pipe(Effect.andThen(fs.writeFileString(path, text, { flag: "wx" })))
          : fs.writeFileString(path, text, options)
      const failure = yield* publishTranslations(editsFor(files)).pipe(
        Effect.provideService(FileSystem.FileSystem, { ...fs, writeFileString: failedWrite }),
        Effect.flip,
        Effect.orDie
      )
      expect(failure.message).toContain("Could not prepare the translated file")
      const first = yield* fs.readFileString(files.first)
      const second = yield* fs.readFileString(files.second)
      const names = yield* fs.readDirectory(files.root)
      expect([first, second]).toEqual(["original first", "original second"])
      expect(names).toHaveLength(2)
    })
  )

  it.effect(
    "restores the current file on install failure and retains earlier originals",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const files = yield* fixture()
      const failedLink: FileSystem.FileSystem["link"] = (from: string, to: string) =>
        to === files.second && path.basename(from) === "translated" ? fs.link(from, from) : fs.link(from, to)
      const failure = yield* publishTranslations(editsFor(files)).pipe(
        Effect.provideService(FileSystem.FileSystem, { ...fs, link: failedLink }),
        Effect.flip,
        Effect.orDie
      )
      expect(failure.message).toContain("Could not install the translation")
      const names = yield* fs.readDirectory(files.root)
      const directory = yield* A.findFirst(names, Str.startsWith(".i18n-fill-first.ts-")).pipe(
        Effect.fromOption,
        Effect.orDie
      )
      expect(A.some(names, Str.startsWith(".i18n-fill-second.ts-"))).toBe(false)
      const recovery = yield* fs.readFileString(path.join(files.root, directory, "original"))
      const first = yield* fs.readFileString(files.first)
      const second = yield* fs.readFileString(files.second)
      expect([first, second, recovery]).toEqual(["translated first", "original second", "original first"])
    })
  )

  it.effect(
    "completes the in-flight pathname handoff before honoring interruption and retains its original",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CommandFailed | PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const files = yield* fixture()
      const installing = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const pausedLink: FileSystem.FileSystem["link"] = (from: string, to: string) =>
        to === files.first && path.basename(from) === "translated"
          ? Deferred.succeed(installing, undefined).pipe(
              Effect.andThen(Deferred.await(release)),
              Effect.andThen(fs.link(from, to))
            )
          : fs.link(from, to)
      const child = yield* Effect.forkChild(
        publishTranslations(editsFor(files)).pipe(
          Effect.provideService(FileSystem.FileSystem, { ...fs, link: pausedLink })
        ),
        { startImmediately: true }
      )
      yield* Deferred.await(installing)
      const interrupter = yield* Effect.forkChild(Fiber.interrupt(child), { startImmediately: true })
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(interrupter)
      const stopped = yield* Fiber.await(child)
      expect(Exit.isFailure(stopped) && Cause.hasInterruptsOnly(stopped.cause)).toBe(true)
      const names = yield* fs.readDirectory(files.root)
      const directory = yield* A.findFirst(names, Str.startsWith(".i18n-fill-first.ts-")).pipe(
        Effect.fromOption,
        Effect.orDie
      )
      const recovery = yield* fs.readFileString(path.join(files.root, directory, "original"))
      const first = yield* fs.readFileString(files.first)
      const second = yield* fs.readFileString(files.second)
      expect([first, second, recovery]).toEqual(["translated first", "original second", "original first"])
    })
  )
})
