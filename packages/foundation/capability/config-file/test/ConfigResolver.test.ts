import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { ConfigResolver } from "@beep/config-file/ConfigResolver"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

interface Denial {
  readonly method: string
  readonly path: string
}

const denied = ({ method, path }: Denial) => Effect.fail(MemoryFileSystem.failure("PermissionDenied", { method, path }))

const DeniedFsWithEveryCandidate = MemoryFileSystem.layerWith(
  {
    "/a/.apprc": "{}",
    "/a/b/.apprc": "{}",
    "/a/b/.git": MemoryFileSystem.directory(),
    "/a/b/pnpm-workspace.yaml": "",
    "/etc/acme/.apprc": "{}"
  },
  {
    faults: {
      access: (path) => denied({ method: "access", path }),
      readFile: (path) => denied({ method: "readFile", path })
    }
  }
)

const TestPath = Path.layer
const HostilePlatform = Layer.mergeAll(DeniedFsWithEveryCandidate, TestPath)

describe("ConfigResolver error absorption: every candidate exists, so none() can only come from an absorbed denial", () => {
  it.layer(HostilePlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "explicitPath yields none() when the filesystem denies permission",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.explicitPath("/a/.apprc")
        const result = yield* resolver.resolve
        assertNone(result)
      })
    )
  })

  it.layer(HostilePlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "staticDir yields none() when the filesystem denies permission",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.staticDir({ dir: "/a", filename: ".apprc" })
        const result = yield* resolver.resolve
        assertNone(result)
      })
    )
  })

  it.layer(HostilePlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "upwardWalk yields none() when the filesystem denies permission",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({ filename: ".apprc", cwd: "/a/b" })
        const result = yield* resolver.resolve
        assertNone(result)
      })
    )
  })

  it.layer(HostilePlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "workspaceRoot yields none() when the filesystem denies permission",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.workspaceRoot({ filename: ".apprc", cwd: "/a/b" })
        const result = yield* resolver.resolve
        assertNone(result)
      })
    )
  })

  it.layer(HostilePlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "gitRoot yields none() when the filesystem denies permission",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.gitRoot({ filename: ".apprc", cwd: "/a/b" })
        const result = yield* resolver.resolve
        assertNone(result)
      })
    )
  })

  it.layer(HostilePlatform, { timeout: "30 seconds" })((it) => {
    it.effect(
      "systemEtc yields none() when the filesystem denies permission",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.systemEtc({ app: "acme", filename: ".apprc" })
        const result = yield* resolver.resolve
        assertNone(result)
      })
    )
  })

  it("every resolver names itself", () => {
    assert.strictEqual(ConfigResolver.explicitPath("/x").name, "explicit")
    assert.strictEqual(ConfigResolver.staticDir({ dir: "/x", filename: "y" }).name, "static")
    assert.strictEqual(ConfigResolver.upwardWalk({ filename: "y" }).name, "walk")
    assert.strictEqual(ConfigResolver.workspaceRoot({ filename: "y" }).name, "workspace")
    assert.strictEqual(ConfigResolver.gitRoot({ filename: "y" }).name, "git")
    assert.strictEqual(ConfigResolver.systemEtc({ app: "y", filename: "z" }).name, "system")
  })
})

describe("ConfigResolver: an unreadable ancestor must not abort root discovery", () => {
  const unreadableAncestorFs = MemoryFileSystem.layerWith(
    {
      "/a/.git": MemoryFileSystem.directory(),
      "/a/.apprc": "{}",
      "/a/b/.git": MemoryFileSystem.directory(),
      "/a/b/.apprc": "{}",
      "/a/b/c": MemoryFileSystem.directory()
    },
    {
      faults: {
        access: (path) => (Str.startsWith("/a/b/")(path) ? denied({ method: "access", path }) : undefined),
        readFile: (path) => denied({ method: "readFile", path })
      }
    }
  )

  it.layer(Layer.mergeAll(unreadableAncestorFs, Path.layer), { timeout: "30 seconds" })((it) => {
    it.effect(
      "gitRoot finds the root above an unreadable ancestor whose .git would otherwise stop discovery",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const found = yield* ConfigResolver.gitRoot({ filename: ".apprc", cwd: "/a/b/c" }).resolve
        assertSome(found, "/a/.apprc")
      })
    )
  })

  it.layer(Layer.mergeAll(unreadableAncestorFs, Path.layer), { timeout: "30 seconds" })((it) => {
    it.effect(
      "upwardWalk skips an unreadable directory and keeps ascending",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const found = yield* ConfigResolver.upwardWalk({ filename: ".apprc", cwd: "/a/b/c" }).resolve
        assertSome(found, "/a/.apprc")
      })
    )
  })
})
