/**
 * Proves that source changes alone affect the manifest inventory and that the public-surface law flags illegal
 * exposure while allowing additions of an already opened kind.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { readPackage } from "../src/commands/Laws/Internals.check.ts"
import { manifestReachability, manifestSurface } from "../src/commands/Manifests/Reachability.task.ts"
import { inTree, json } from "./support/tree.ts"

const library = "packages/catalog/domain"
const manifest = `${library}/package.json`
const original = `${library}/src/Items/Original.rules.ts`
const added = `${library}/src/Items/Added.rules.ts`
const existing = "export const value = 1\n"

const catalog = {
  [manifest]: json({
    name: "@inventory/catalog-domain",
    beep: { family: "context", layer: "domain" },
    exports: {
      "./*.rules": "./src/*.rules.ts",
      "./Items/internal/*": null
    }
  }),
  [original]: existing,
  [`${library}/src/Items/internal/hidden.ts`]: existing,
  [`${library}/src/Items/Local.ts`]: existing
}

const inventory = Effect.flatMap(Repo, (repo) =>
  repo.workspaces.pipe(
    Effect.flatMap(Effect.forEach(readPackage, { concurrency: 1 })),
    Effect.map(A.flatMap(manifestReachability))
  )
)

const surface = manifestSurface({ directories: [library], inventory: true })
const vendor = manifestSurface({ directories: ["packages/vendor"], inventory: false })

describe("manifest source reachability", () => {
  it.effect(
    "rereads sources with the same manifest and permits a valid kind addition",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      yield* inTree(
        catalog,
        Effect.gen(function* () {
          const repo = yield* Repo
          const before = yield* inventory
          expect(before).toEqual([{ file: original, key: "./*.rules", subpath: "./Items/Original.rules" }])

          yield* repo.write(repo.join(repo.root, added), existing)
          const extended = yield* inventory
          expect(extended).toEqual([{ file: added, key: "./*.rules", subpath: "./Items/Added.rules" }, ...before])
          const { issues: breaks } = yield* surface
          expect(breaks).toEqual([])

          yield* repo.remove(repo.join(repo.root, original))
          const reduced = yield* inventory
          const text = yield* repo.text(repo.join(repo.root, manifest))
          expect(reduced).toEqual([{ file: added, key: "./*.rules", subpath: "./Items/Added.rules" }])
          expect(text).toBe(catalog[manifest])
        })
      )
    })
  )

  it.effect(
    "honors exact overrides, nested denials and more specific patterns across conditional targets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const paths = yield* inTree(
        {
          [manifest]: json({
            name: "@inventory/catalog-domain",
            exports: {
              // Keep the general pattern first to show that manifest insertion order cannot defeat a denial.
              "./*": "./src/*.ts",
              "./*.rules": { types: "./src/*.rules.d.ts", default: "./src/*.rules.ts" },
              "./Items/Original.rules": "./src/Replacement.ts",
              "./Items/internal/*": null
            }
          }),
          [original]: existing,
          [`${library}/src/Other.rules.ts`]: existing,
          [`${library}/src/Other.rules.d.ts`]: "export declare const value: number\n",
          [`${library}/src/Replacement.ts`]: existing,
          [`${library}/src/Items/internal/Hidden.rules.ts`]: existing
        },
        inventory
      )
      expect(paths).toEqual([
        { file: `${library}/src/Other.rules.d.ts`, key: "./*.rules", subpath: "./Other.rules" },
        { file: `${library}/src/Other.rules.d.ts`, key: "./*", subpath: "./Other.rules.d" },
        { file: `${library}/src/Other.rules.ts`, key: "./*.rules", subpath: "./Other.rules" },
        { file: `${library}/src/Replacement.ts`, key: "./Items/Original.rules", subpath: "./Items/Original.rules" },
        { file: `${library}/src/Replacement.ts`, key: "./*", subpath: "./Replacement" }
      ])
    })
  )

  it.effect(
    "finds a newly exposed internal source and reports its owned public-surface break",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const leaked = `${library}/src/Other/internal/Leaked.rules.ts`
      yield* inTree(
        catalog,
        Effect.gen(function* () {
          const repo = yield* Repo
          const { issues: before } = yield* surface
          expect(before).toEqual([])
          yield* repo.write(repo.join(repo.root, leaked), existing)

          const paths = yield* inventory
          const { issues: breaks } = yield* surface
          expect(paths).toContainEqual({
            file: leaked,
            key: "./*.rules",
            subpath: "./Other/internal/Leaked.rules"
          })
          expect(breaks).toHaveLength(2)
          expect(breaks).toContainEqual(
            expect.objectContaining({
              vendored: false,
              finding: expect.objectContaining({ field: "exports (reachable-internal)", path: leaked })
            })
          )
          expect(breaks).toContainEqual(
            expect.objectContaining({
              vendored: false,
              finding: expect.objectContaining({ field: "exports (undenied-internal)", path: manifest })
            })
          )
        })
      )
    })
  )

  it.effect(
    "reports a removed exact target and preserves the vendored designation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const gone = "packages/vendor/src/Gone.ts"
      yield* inTree(
        {
          "packages/vendor/package.json": json({ name: "@fixture/vendor", exports: { "./Gone": "./src/Gone.ts" } }),
          "packages/vendor/vendor.json": "{}",
          [gone]: existing
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const { issues: before } = yield* vendor
          expect(before).toEqual([])
          yield* repo.remove(repo.join(repo.root, gone))

          const paths = yield* inventory
          const { issues: breaks } = yield* vendor
          expect(paths).toEqual([])
          expect(breaks).toEqual([
            expect.objectContaining({
              finding: expect.objectContaining({ field: "exports (dead-key)", path: "packages/vendor/package.json" }),
              vendored: true
            })
          ])
        })
      )
    })
  )
})
