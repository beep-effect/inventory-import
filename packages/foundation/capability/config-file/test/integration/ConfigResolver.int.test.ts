import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { ConfigResolver } from "@beep/config-file/ConfigResolver"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { UnknownValue } from "@beep/schema/Wire"

const Platform = Layer.mergeAll(MemoryFileSystem.layer, Path.layer)

describe("ConfigResolver against a real filesystem", () => {
  it.layer(Platform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "upwardWalk finds a nearer file before a higher one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const deep = path.join(root, "a", "b")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")
        yield* fs.writeFileString(path.join(root, "a", ".apprc"), "{}")

        const resolver = ConfigResolver.upwardWalk({
          filename: ".apprc",
          cwd: deep,
          stopAt: root
        })
        const found = yield* resolver.resolve

        assertSome(found, path.join(root, "a", ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "gitRoot anchors on the .git marker",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const deep = path.join(root, "pkg", "src")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.makeDirectory(path.join(root, ".git"))
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.gitRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "gitRoot anchors on a .git file (worktree)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const deep = path.join(root, "pkg", "src")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(path.join(root, ".git"), "gitdir: /elsewhere/.git/worktrees/pkg")
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.gitRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "workspaceRoot anchors on pnpm-workspace.yaml",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const deep = path.join(root, "packages", "pkg")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n")
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.workspaceRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "workspaceRoot anchors on a package.json with a workspaces field",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const deep = path.join(root, "packages", "pkg")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(
          path.join(root, "package.json"),
          Result.getOrThrow(S.encodeUnknownResult(UnknownValue.FromJson)({ workspaces: ["packages/*"] }))
        )
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.workspaceRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "upwardWalk yields none() when nothing is found before stopAt",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const found = yield* ConfigResolver.upwardWalk({
          filename: ".missing",
          cwd: root,
          stopAt: root
        }).resolve
        assertNone(found)
      }, Effect.orDie)
    )

    it.effect(
      "upwardWalk does not see a file above stopAt, the one case where stopAt halts the ascent before a match",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const mid = path.join(root, "mid")
        const leaf = path.join(mid, "leaf")
        yield* fs.makeDirectory(leaf, { recursive: true })
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.upwardWalk({
          filename: ".apprc",
          cwd: leaf,
          stopAt: mid
        }).resolve

        assertNone(found)
      }, Effect.orDie)
    )

    it.effect(
      "systemEtc returns some(candidate) for a file under <dir>/<app>",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const appDir = path.join(root, "acme")
        yield* fs.makeDirectory(appDir, { recursive: true })
        yield* fs.writeFileString(path.join(appDir, ".apprc"), "{}")

        const found = yield* ConfigResolver.systemEtc({
          app: "acme",
          filename: ".apprc",
          dir: root
        }).resolve

        assertSome(found, path.join(appDir, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "gitRoot probes the anchored root, not the ascent chain, so a config below the root is not found",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const sub = path.join(root, "sub")
        const deep = path.join(sub, "pkg")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.makeDirectory(path.join(root, ".git"))
        yield* fs.writeFileString(path.join(sub, ".apprc"), "{}")

        const found = yield* ConfigResolver.gitRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertNone(found)
      }, Effect.orDie)
    )

    it.effect(
      "gitRoot anchors on the nearest .git when repositories are nested, not the furthest accepting ancestor",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const inner = path.join(root, "inner")
        const deep = path.join(inner, "pkg")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.makeDirectory(path.join(root, ".git"))
        yield* fs.makeDirectory(path.join(inner, ".git"))
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")
        yield* fs.writeFileString(path.join(inner, ".apprc"), "{}")

        const found = yield* ConfigResolver.gitRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(inner, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "upwardWalk: an earlier-listed subpath wins over a later one in the same directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        yield* fs.makeDirectory(path.join(root, ".config"), {
          recursive: true
        })
        yield* fs.writeFileString(path.join(root, ".config", ".apprc"), "{}")
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const resolver = ConfigResolver.upwardWalk({
          filename: ".apprc",
          cwd: root,
          stopAt: root,
          subpaths: [".config", "."]
        })
        const found = yield* resolver.resolve

        assertSome(found, path.join(root, ".config", ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "upwardWalk searches stopAt itself, not just directories strictly above it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const deep = path.join(root, "a", "b")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const resolver = ConfigResolver.upwardWalk({
          filename: ".apprc",
          cwd: deep,
          stopAt: root
        })
        const found = yield* resolver.resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "workspaceRoot absorbs an unparsable package.json and keeps ascending to the real root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const malformedDir = path.join(root, "malformed")
        const deep = path.join(malformedDir, "pkg")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(path.join(malformedDir, "package.json"), "{ not json")
        yield* fs.writeFileString(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n")
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.workspaceRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )

    it.effect(
      "workspaceRoot does not treat a package.json without a workspaces field as a root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path | Scope.Scope> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "cf-" }).pipe(Effect.orDie)
        const decoyDir = path.join(root, "mid")
        const deep = path.join(decoyDir, "deep")
        yield* fs.makeDirectory(deep, { recursive: true })
        yield* fs.writeFileString(
          path.join(decoyDir, "package.json"),
          Result.getOrThrow(S.encodeUnknownResult(UnknownValue.FromJson)({ name: "decoy" }))
        )
        yield* fs.writeFileString(
          path.join(root, "package.json"),
          Result.getOrThrow(S.encodeUnknownResult(UnknownValue.FromJson)({ workspaces: ["packages/*"] }))
        )
        yield* fs.writeFileString(path.join(root, ".apprc"), "{}")

        const found = yield* ConfigResolver.workspaceRoot({
          filename: ".apprc",
          cwd: deep
        }).resolve

        assertSome(found, path.join(root, ".apprc"))
      }, Effect.orDie)
    )
  })
})
