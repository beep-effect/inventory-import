/**
 * Coverage tests for {@link Lockfile} error formatting, name rewrites, and lazy indexes.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"

import { Lockfile, LockfileFramingError, LockfileParseError } from "@beep/lockfiles/Lockfile"
import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
import { PnpmExtension } from "@beep/lockfiles/PnpmExtension"
import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"
import { WorkspaceDependency } from "@beep/lockfiles/WorkspaceDependency"

it.effect(
  "public failure messages explain each parsing and framing outcome",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Lockfile> {
    assert.strictEqual(
      LockfileParseError.make({ format: "npm", stage: "Syntax", cause: "bad" }).message,
      "Failed to parse npm lockfile: the content is not well-formed"
    )
    assert.strictEqual(
      LockfileParseError.make({ format: "bun", stage: "Validation", cause: "bad" }).message,
      "Failed to parse bun lockfile: the content does not have the expected bun shape"
    )
    assert.strictEqual(
      LockfileFramingError.make({ format: "pnpm", reason: "NoImporters", documents: 1 }).message,
      "Failed to parse pnpm lockfile: the lockfile document declares no importers, so it describes no workspace"
    )
    assert.strictEqual(
      LockfileFramingError.make({ format: "pnpm", reason: "UnexpectedDocuments", documents: 3 }).message,
      "Failed to parse pnpm lockfile: expected at most two YAML documents (an env preamble and the lockfile) but the content carries 3"
    )
    assert.strictEqual(
      LockfileFramingError.make({ format: "yarn", reason: "UnexpectedDocuments", documents: 2 }).message,
      "Failed to parse yarn lockfile: expected a single YAML document but the content carries 2"
    )
    assert.strictEqual(
      LockfileFramingError.make({ format: "pnpm", reason: "NoLockfileDocument", documents: 0 }).message,
      "Failed to parse pnpm lockfile: the content carries no lockfile document (0 YAML document(s) found)"
    )
    const invalidNpm = yield* Effect.flip(Lockfile.parse('{"lockfileVersion":3}', { format: "npm" }))
    assert.isTrue(LockfileParseError.is(invalidNpm))
    const emptyPnpm = yield* Effect.flip(Lockfile.parse("lockfileVersion: '9.0'\nimporters: {}\n", { format: "pnpm" }))
    assert.isTrue(LockfileFramingError.is(emptyPnpm))
  })
)

it.effect(
  "name rewrites preserve metadata and handle absent, empty, identical and changed endpoints",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const workspace = ResolvedPackage.make({
      name: "core",
      version: "0.0.0",
      instanceId: "core",
      isWorkspace: true,
      relativePath: "core",
      dependencies: { util: "workspace:*" },
      peerDependencies: { react: "^18" },
      peerDependenciesMeta: { react: { optional: true } },
      resolved: { util: "util" },
      unresolvedEdges: ["missing"]
    })
    const noPath = ResolvedPackage.make({ name: "no-path", version: "0", instanceId: "no-path", isWorkspace: true })
    const external = ResolvedPackage.make({
      name: "external",
      version: "1",
      instanceId: "external",
      isWorkspace: false
    })
    const edge = WorkspaceDependency.make({
      from: "core",
      to: "util",
      depType: "dependencies",
      constraint: "workspace:*"
    })
    const importer = LockfileImporter.make({ path: "core", dependencies: [] })
    const extension = PnpmExtension.make({ overrides: R.singleton("react", "18") })
    const model = Lockfile.make({
      format: "pnpm",
      lockfileVersion: "9",
      packages: [workspace, noPath, external],
      workspaceDependencies: [edge],
      importers: [importer],
      extension
    })
    for (const names of [
      HashMap.empty<string, string>(),
      HashMap.fromIterable([
        ["core", ""],
        ["util", ""]
      ]),
      HashMap.fromIterable([
        ["core", "core"],
        ["util", "util"]
      ])
    ]) {
      const same = model.withImporterNames(names)
      assert.strictEqual(same.packages[0], workspace)
      assert.strictEqual(same.workspaceDependencies[0], edge)
    }
    const rewriteCases: ReadonlyArray<readonly [HashMap.HashMap<string, string>, string, string]> = [
      [HashMap.fromIterable([["core", "@app/core"]]), "@app/core", "util"],
      [HashMap.fromIterable([["util", "@app/util"]]), "core", "@app/util"],
      [
        HashMap.fromIterable([
          ["core", "@app/core"],
          ["util", "@app/util"]
        ]),
        "@app/core",
        "@app/util"
      ]
    ]
    for (const [names, expectedFrom, expectedTo] of rewriteCases) {
      const rewritten = model.withImporterNames(names)
      assert.deepStrictEqual(rewritten.workspaceDependencies, [
        WorkspaceDependency.make({
          from: expectedFrom,
          to: expectedTo,
          depType: edge.depType,
          constraint: edge.constraint
        })
      ])
      assert.deepStrictEqual(rewritten.packages[0], workspace.withName(expectedFrom))
      assert.strictEqual(rewritten.packages[1], noPath)
      assert.strictEqual(rewritten.packages[2], external)
      assert.deepStrictEqual(rewritten.importers, model.importers)
      assert.deepStrictEqual(
        rewritten.extension,
        extension,
        "PnpmExtension is a branded S.Opaque, so Lockfile.make admits an equal copy, not the receiver's object"
      )
      assert.strictEqual(
        rewritten.importers[0],
        importer,
        "S.Class entries are kept by reference instead of re-validating the whole lockfile"
      )
    }
  })
)

it.effect(
  "lazy indexes retain duplicate names, use the first duplicate instance and answer repeat misses",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const first = ResolvedPackage.make({ name: "shared", version: "1", instanceId: "same", isWorkspace: false })
    const second = ResolvedPackage.make({ name: "shared", version: "2", instanceId: "same", isWorkspace: true })
    const importer = LockfileImporter.make({ path: ".", dependencies: [] })
    const model = Lockfile.make({
      format: "npm",
      lockfileVersion: "3",
      packages: [first, second],
      workspaceDependencies: [],
      importers: [importer]
    })
    assert.deepStrictEqual(model.packagesNamed("shared"), [first, second])
    assert.deepStrictEqual(model.packagesNamed("shared"), [first, second])
    assert.deepStrictEqual(model.packagesNamed("missing"), [])
    assertSome(model.packageByInstanceId("same"), first)
    assertNone(model.packageByInstanceId("missing"))
    assertSome(model.importer("."), importer)
    assertNone(model.importer("missing"))
    assert.deepStrictEqual(model.workspacePackages, [second])
  })
)
