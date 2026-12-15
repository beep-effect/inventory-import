import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"

import { ConfigFile } from "@beep/config-file/ConfigFile"
import { ConfigMatch, ConfigResolver } from "@beep/config-file/ConfigResolver"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { MergeStrategy } from "@beep/config-file/MergeStrategy"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { $I } from "../src/internal/identity.ts"
import { matchOf, probeOf } from "./support/probes.ts"

const platform = (files: MemoryFileSystem.Seed): Layer.Layer<FileSystem.FileSystem | Path.Path> =>
  Layer.mergeAll(MemoryFileSystem.layerWith(files), Path.layer)

class Doc extends S.Opaque<Doc, { readonly brand: unique symbol }>()(
  S.Struct({ from: S.String }).pipe(
    $I.annotate("ResolverMatchDoc", { description: "A document naming where it came from." })
  )
) {}

class DocConfig extends ConfigFile.Service<DocConfig, Doc>()("test/DocConfig") {}

describe("ConfigResolver.upwardWalk filenames", () => {
  it.layer(platform({ "/repo/pkg/app.toml": "", "/repo/.app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "exhausts every candidate in one directory before ascending, so a nearer later candidate beats an ancestor's first",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml", ".config/app.toml"],
          cwd: "/repo/pkg"
        })
        const found = yield* resolver.resolve
        assertSome(found, "/repo/pkg/app.toml")
      })
    )
  })

  it.layer(platform({ "/repo/.app.toml": "", "/repo/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "probes the candidates in the order given, within one directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml"],
          cwd: "/repo"
        })
        const found = yield* resolver.resolve
        assertSome(found, "/repo/.app.toml")
      })
    )
  })

  it.layer(platform({ "/repo/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "still ascends when no candidate matches at the start directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml"],
          cwd: "/repo/pkg/src"
        })
        const found = yield* resolver.resolve
        assertSome(found, "/repo/app.toml")
      })
    )
  })

  it.layer(platform({ "/repo/b.toml": "", "/repo/.config/a.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "crosses filenames with subpaths, subpath-major: ./b.toml beats .config/a.toml",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: ["a.toml", "b.toml"],
          subpaths: [".", ".config"],
          cwd: "/repo"
        })
        const found = yield* resolver.resolve
        assertSome(found, "/repo/b.toml")
      })
    )
  })

  it.layer(platform({ "/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "honors stopAt with a candidate list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml"],
          cwd: "/repo/pkg",
          stopAt: "/repo"
        })
        const found = yield* resolver.resolve
        assertNone(found)
      })
    )
  })
})

describe("ConfigResolver.upwardWalk name", () => {
  it('defaults to "walk"', () => {
    assert.strictEqual(ConfigResolver.upwardWalk({ filename: "app.toml" }).name, "walk")
  })

  it("reports the caller's name so two walks are distinguishable", () => {
    const xdgTree = ConfigResolver.upwardWalk({
      filename: "config.toml",
      subpaths: [".config/app"],
      name: "walk:xdg-tree"
    })
    const flat = ConfigResolver.upwardWalk({ filename: "app.config.toml", name: "walk:flat-file" })
    assert.strictEqual(xdgTree.name, "walk:xdg-tree")
    assert.strictEqual(flat.name, "walk:flat-file")
  })
})

describe("ConfigResolver match reporting", () => {
  it.layer(platform({ "/repo/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "upwardWalk reports the anchor directory and the matching candidate",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml"],
          subpaths: ["."],
          cwd: "/repo/pkg/src"
        })
        const match = yield* matchOf(resolver)
        assertSome(
          match,
          ConfigMatch.make({ path: "/repo/app.toml", dir: "/repo", filename: "app.toml", subpath: "." })
        )
      })
    )
  })

  it.layer(platform({ "/etc/app/config.json": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "staticDir reports its dir and filename",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.staticDir({ dir: "/etc/app", filename: "config.json" })
        const match = yield* matchOf(resolver)
        assertSome(match, ConfigMatch.make({ path: "/etc/app/config.json", dir: "/etc/app", filename: "config.json" }))
      })
    )
  })

  it.layer(platform({ "/repo/.git": "", "/repo/.config/config.json": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "gitRoot anchors on the repository root, not the subpath directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.gitRoot({
          filename: "config.json",
          subpaths: [".config"],
          cwd: "/repo/pkg"
        })
        const match = yield* matchOf(resolver)
        assertSome(
          match,
          ConfigMatch.make({
            path: "/repo/.config/config.json",
            dir: "/repo",
            filename: "config.json",
            subpath: ".config"
          })
        )
      })
    )
  })

  it.layer(platform({ "/somewhere/else.json": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "explicitPath reports the path alone: it has no anchor",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.explicitPath("/somewhere/else.json")
        const match = yield* matchOf(resolver)
        assertSome(match, ConfigMatch.make({ path: "/somewhere/else.json" }))
      })
    )
  })

  it.layer(
    ConfigFile.layer(DocConfig, {
      schema: Doc,
      codec: JsonCodec,
      strategy: MergeStrategy.firstMatch<Doc>(),
      resolvers: [
        ConfigResolver.upwardWalk({ filenames: [".app.json", "app.json"], cwd: "/repo/pkg", name: "walk:project" })
      ]
    }).pipe(Layer.provide(platform({ "/repo/app.json": `{"from":"repo"}` }))),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "ConfigFile.discover carries the match onto every source",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig> {
        const config = yield* DocConfig
        const sources = yield* config.discover
        assert.lengthOf(sources, 1)
        const source = yield* A.head(sources).pipe(Effect.fromOption)
        const match = yield* Effect.fromNullishOr(source.match)
        assert.strictEqual(match.dir, "/repo")
        assert.strictEqual(match.filename, "app.json")
        assert.strictEqual(source.resolver, "walk:project")
      })
    )
  })

  it.layer(
    ConfigFile.layer(DocConfig, {
      schema: Doc,
      codec: JsonCodec,
      strategy: MergeStrategy.firstMatch<Doc>(),
      resolvers: [{ name: "hand-rolled", resolve: Effect.succeedSome("/repo/app.json") }]
    }).pipe(Layer.provide(platform({ "/repo/app.json": `{"from":"repo"}` }))),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "ConfigFile.discover degrades to a bare path for a resolver without resolveMatch",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, DocConfig> {
        const config = yield* DocConfig
        const sources = yield* config.discover
        const source = yield* A.head(sources).pipe(Effect.fromOption)
        assert.deepStrictEqual(
          source.match,
          ConfigMatch.make({ path: "/repo/app.json" }),
          "a resolver from outside the package implements resolve only and still yields a source"
        )
      })
    )
  })
})

describe("ConfigResolver probe reporting", () => {
  it.layer(platform({ "/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "upwardWalk reports every candidate when nothing matches, directory-major",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml"],
          cwd: "/repo/pkg",
          stopAt: "/repo"
        })
        const probe = yield* probeOf(resolver)
        assertNone(probe.match)
        assert.deepStrictEqual(probe.probed, [
          "/repo/pkg/.app.toml",
          "/repo/pkg/app.toml",
          "/repo/.app.toml",
          "/repo/app.toml"
        ])
      })
    )
  })

  it.layer(platform({ "/repo/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "upwardWalk reports only the checked prefix when a candidate matches",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({
          filenames: [".app.toml", "app.toml"],
          cwd: "/repo/pkg"
        })
        const probe = yield* probeOf(resolver)
        assertSome(probe.match, ConfigMatch.make({ path: "/repo/app.toml", dir: "/repo", filename: "app.toml" }))
        assert.deepStrictEqual(
          probe.probed,
          ["/repo/pkg/.app.toml", "/repo/pkg/app.toml", "/repo/.app.toml", "/repo/app.toml"],
          "firstMatch short-circuits, so nothing above /repo and no later candidate there was checked"
        )
      })
    )
  })

  it.layer(platform({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "explicitPath and staticDir report their single candidate, hit or miss",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const explicitMiss = yield* probeOf(ConfigResolver.explicitPath("/nope.json"))
        assertNone(explicitMiss.match)
        assert.deepStrictEqual(explicitMiss.probed, ["/nope.json"])

        const staticMiss = yield* probeOf(ConfigResolver.staticDir({ dir: "/etc/app", filename: "config.json" }))
        assertNone(staticMiss.match)
        assert.deepStrictEqual(staticMiss.probed, ["/etc/app/config.json"])
      })
    )
  })

  it.layer(platform({}), { timeout: "30 seconds" })((it) => {
    it.effect(
      "gitRoot reports no candidates when there is no root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const noRoot = yield* probeOf(ConfigResolver.gitRoot({ filename: "config.json", cwd: "/repo/pkg" }))
        assertNone(noRoot.match)
        assert.deepStrictEqual(
          noRoot.probed,
          [],
          "the fallback dies rather than yielding [], so a missing resolveProbe cannot pass"
        )
      })
    )
  })

  it.layer(platform({ "/repo/.git": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "gitRoot reports its subpath candidates under a root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const rootedMiss = yield* probeOf(
          ConfigResolver.gitRoot({
            filename: "config.json",
            subpaths: [".", ".config"],
            cwd: "/repo/pkg"
          })
        )
        assertNone(rootedMiss.match)
        assert.deepStrictEqual(rootedMiss.probed, ["/repo/config.json", "/repo/.config/config.json"])
      })
    )
  })

  it.layer(platform({ "/repo/app.toml": "" }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "derive resolve and resolveMatch from the same probe: the three never disagree",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, FileSystem.FileSystem | Path.Path> {
        const resolver = ConfigResolver.upwardWalk({ filename: "app.toml", cwd: "/repo", stopAt: "/repo" })
        const probe = yield* probeOf(resolver)
        const match = yield* matchOf(resolver)
        const resolved = yield* resolver.resolve
        O.match(probe.match, {
          onNone: () => {
            assertNone(match)
            assertNone(resolved)
          },
          onSome: (expected) => {
            assertSome(match, expected)
            assertSome(resolved, expected.path)
          }
        })
      })
    )
  })
})
