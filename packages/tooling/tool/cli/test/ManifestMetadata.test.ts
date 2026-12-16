/**
 * Exercises workspace selection, metadata findings and lossless scoped repair through the manifests command.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import type { CliError } from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as TestConsole from "effect/testing/TestConsole"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { identityAt } from "../src/commands/Manifests/ManifestIdentity.rules.ts"
import { metadataOf } from "../src/commands/Manifests/ManifestMetadata.rules.ts"
import { manifestsCommand } from "../src/commands/Manifests/Manifests.command.ts"
import { inTree, json } from "./support/tree.ts"

const run = Command.runWith(manifestsCommand, { version: "0.0.0" })
const driver = "packages/drivers/d1"
const app = "apps/inventory"
const vendor = "packages/drivers/upstream"
const canonical = "https://github.com/beep-effect/inventory-import.git"
const fields = {
  name: "@beep/d1",
  type: "module",
  private: true,
  license: "MIT",
  version: "0.0.0",
  description: "Read an inventory record from D1.",
  repository: { type: "git", url: canonical, directory: driver },
  exports: { "./package.json": "./package.json" },
  beep: { family: "drivers" }
}

const withConsole = Effect.provide(TestConsole.layer)
const transcript = TestConsole.logLines.pipe(Effect.map((messages) => A.join(A.map(messages, String), "\n")))

describe("workspace identity", () => {
  it.each([
    [
      "packages/catalog/domain",
      "@inventory/catalog-domain",
      { family: "context", context: "catalog", layer: "domain" }
    ],
    ["packages/foundation/primitive/token", "@beep/token", { family: "foundation", kind: "primitive" }],
    ["packages/foundation/ui-system/controls", "@inventory/controls", { family: "ui-system", layer: "library" }],
    ["packages/tooling/tool/inspect", "@beep/inspect", { family: "tooling", kind: "tool" }]
  ] as const)("derives the registered package shape for %s", (directory, name, beep) => {
    expect(O.getOrUndefined(identityAt(directory))).toEqual({ name, family: beep.family, beep })
  })

  it.each([
    "other/drivers/d1",
    "packages/catalog/model",
    "packages/foundation/other/token",
    "packages/foundation/primitive/Token",
    "packages/tooling/other/inspect",
    "packages/tooling/tool/inspect/nested"
  ])("refuses the unrecognized path %s", (directory) => {
    expect(identityAt(directory)).toEqual(O.none())
  })
})

describe("workspace manifest metadata", () => {
  it.each([
    ["HTTP://docs.inventory.tools/guide", []],
    ["https://github.com/beep-effect/inventory-import/wiki", []],
    ["https://github.com/beep-effect/inventory-import/", ["homepage"]],
    ["https://github.com/beep-effect/inventory-import.git", ["homepage"]],
    ["https://github.com/beep-effect/inventory-import/tree/main/docs", ["homepage"]],
    ["https://owner:pass@docs.inventory.tools/guide", ["homepage"]],
    ["https://www.example.org/guide", ["homepage"]],
    ["https://docs.inventory.test/guide", ["homepage"]]
  ] as const)("checks the homepage %s", (homepage, expected) => {
    const { findings } = metadataOf({
      directory: driver,
      manifest: { ...fields, homepage },
      vendored: false,
      consumers: []
    })
    expect(A.map(findings, (finding) => finding.field)).toEqual(expected)
  })

  it("keeps findings and edits in field order", () => {
    const { findings, edits } = metadataOf({
      directory: "packages/catalog/domain",
      manifest: {
        exports: ["./entry.ts"],
        homepage: "https://example.com",
        name: "@inventory/catalog",
        beep: { layer: "host", kind: "tool" },
        private: false
      },
      vendored: false,
      consumers: []
    })
    expect(A.map(findings, (finding) => finding.field)).toEqual([
      "description",
      "homepage",
      "name",
      "version",
      "beep.family",
      "beep.context",
      "beep.layer",
      "beep.kind",
      "license",
      "type",
      "private",
      "repository.type",
      "repository.url",
      "repository.directory"
    ])
    expect(A.map(edits, ({ parent, key }) => [parent, key])).toEqual([
      ["beep", "family"],
      ["beep", "context"],
      ["beep", "layer"],
      [undefined, "license"],
      [undefined, "type"],
      ["repository", "type"],
      ["repository", "url"],
      ["repository", "directory"]
    ])
  })

  it.effect(
    "requires an authored description at the first public module and checks the repaired workspace again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckFailed | CliError> {
      yield* inTree(
        {
          "package.json": json({ workspaces: ["packages/drivers/*", driver] }),
          [`${driver}/package.json`]: json({ ...fields, description: "  " })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const path = repo.join(repo.root, driver, "package.json")
          yield* run([])
          yield* repo.write(repo.join(repo.root, driver, "src", "Row.ts"), "export const row = 1\n")
          const opened = { ...fields, exports: { "./Row": "./src/Row.ts" } }
          for (const description of ["  ", "TODO", "Package description"]) {
            yield* repo.write(path, json({ ...opened, description }))
            const rejected = yield* Effect.result(run([]))
            assertFailure(rejected, CheckFailed.make({}))
          }
          const errors = yield* transcript
          expect(errors).toContain(`[owned] ${driver}/package.json description | expected`)
          const { license, repository, ...broken } = opened
          yield* repo.write(path, json(broken))
          const refused = yield* Effect.result(run([]))
          assertFailure(refused, CheckFailed.make({}))
          yield* run(["--write", "--workspace", driver])
          yield* run([])
          const repaired = yield* repo.text(path)
          expect(repaired).toContain(license)
          expect(repaired).toContain(repository.url)
        }).pipe(withConsole)
      )
    })
  )

  it.effect(
    "checks metadata, gives both declared consumers for a rename and leaves the tree untouched",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const wrong = json({
        ...fields,
        name: "@beep/old-d1",
        license: "BSD-2-Clause",
        version: "2.0.0",
        description: " TODO ",
        homepage: "not a URL",
        bin: "./run.ts",
        repository: { type: "svn", url: "https://github.com/fork/inventory-import", directory: "../d1" },
        beep: { family: "foundation", kind: "primitive" }
      })
      yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/drivers/*", "apps/*"] }),
          [`${driver}/package.json`]: wrong,
          "packages/drivers/old-consumer/package.json": json({
            ...fields,
            dependencies: { "@beep/old-d1": "workspace:*" }
          }),
          "packages/drivers/new-consumer/package.json": json({
            ...fields,
            optionalDependencies: { "@beep/d1": "workspace:*" }
          })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const result = yield* Effect.result(run(["--workspace", driver]))
          const output = yield* transcript
          assertFailure(result, CheckFailed.make({}))
          for (const field of [
            "name",
            "license",
            "version",
            "description",
            "homepage",
            "repository.type",
            "repository.url",
            "repository.directory",
            "beep.family",
            "beep.kind"
          ])
            expect(output).toContain(`[owned] ${driver}/package.json ${field} | expected`)
          expect(output).toContain("packages/drivers/new-consumer, packages/drivers/old-consumer")
          expect(output).toContain(`expected "${canonical}" | actual "https://github.com/fork/inventory-import"`)
          const after = yield* repo.text(repo.join(repo.root, driver, "package.json"))
          expect(after).toBe(wrong)
        }).pipe(withConsole)
      )
    })
  )

  it.effect(
    "repairs scoped metadata and preserves neighboring text, condition order and every version owner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckFailed | CliError> {
      const owned = `{
  "name": "@beep/d1",
  "type": "module",
  "private": true,
  "version": "0.0.0",
  "description": "Read records from D1.",
  "repository": {"type":"git", "url": "old-url", "directory": "${driver}", "host-note": "preserve"},
  "beep": {"family": "drivers", "extra": [true, false]},
  "exports": {"./package.json": "./package.json", "./styles.css": {"types": "./types.d.ts", "default": "./styles.css"}},
  "bin": {"d1": "./run.ts"},
  "scripts": {"check": "tsrs -p tsconfig.json", "custom": "run-task"},
  "dependencies": {"effect": "catalog:"},
  "optionalDependencies": {"other": "workspace:*"},
  "peerDependencies": {"react": "catalog:"},
  "peerDependenciesMeta": {"react": {"optional": true}},
  "sideEffects": ["./styles.css"],
  "custom": {"license": "keep the nested value", "type": "commonjs"}
}
`
      const appManifest = json({ ...fields, name: "@inventory/app", version: "0.6.1", beep: { modules: ["Review"] } })
      const vendorManifest = json({ name: "@beep/upstream", version: "1.2.3", description: "", bin: "./run.ts" })
      const outside = json({ name: "@beep/d1-adjacent", version: "1.0.0" })
      yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/drivers/*", "apps/*"] }),
          [`${driver}/package.json`]: owned,
          [`${app}/package.json`]: appManifest,
          [`${vendor}/package.json`]: vendorManifest,
          [`${vendor}/vendor.json`]: "{}",
          [`${driver}-adjacent/package.json`]: outside,
          [`${driver}/styles.css`]: ""
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const file = repo.join(repo.root, driver, "package.json")
          yield* run(["--preview", "--workspace", driver])
          const preview = yield* transcript
          expect(preview).toContain(`Would repair ${driver}/package.json (license, repository.url)`)
          const before = yield* repo.text(file)
          expect(before).toBe(owned)

          const args = ["--write", "--workspace", driver, "--workspace", app]
          yield* run(args)
          const after = yield* repo.text(file)
          const expected = pipe(
            owned,
            Str.replace("old-url", canonical),
            Str.replace('  "type": "module"', '  "license": "MIT",\n  "type": "module"')
          )
          expect(after).toBe(expected)
          const release = yield* repo.text(repo.join(repo.root, app, "package.json"))
          expect(release).toContain('"version":"0.6.1"')
          expect(release).toContain('"beep":{"modules":["Review"]}')
          const untouchedVendor = yield* repo.text(repo.join(repo.root, vendor, "package.json"))
          expect(untouchedVendor).toBe(vendorManifest)
          const untouchedAdjacent = yield* repo.text(repo.join(repo.root, `${driver}-adjacent`, "package.json"))
          expect(untouchedAdjacent).toBe(outside)
          yield* run(args)
          const repeated = yield* repo.text(file)
          expect(repeated).toBe(after)
          const output = yield* transcript
          expect(output).toContain("Repaired 0 owned workspace manifests.")
        }).pipe(withConsole)
      )
    })
  )

  it.effect(
    "inventories only root-declared paths and reports vendor findings apart from owned findings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckFailed | CliError> {
      yield* inTree(
        {
          "package.json": json({
            name: "root",
            workspaces: ["packages/drivers/*", `${driver}`, `!${driver}-excluded`]
          }),
          [`${driver}/package.json`]: json(fields),
          [`${vendor}/package.json`]: json({
            name: "@beep/upstream",
            description: "Placeholder",
            bin: "./run.ts",
            exports: fields.exports
          }),
          [`${vendor}/vendor.json`]: "{}",
          [`${driver}-excluded/package.json`]: json(fields),
          "packages/not-declared/package.json": json(fields)
        },
        Effect.gen(function* () {
          yield* run(["--inventory"])
          const output = yield* transcript
          expect(output).toContain(`[owned] ${driver} | "@beep/d1" | drivers | version owner private`)
          expect(output).toContain(`[vendor] ${vendor}/package.json description | expected`)
          expect(output).toContain("2 (1 owned, 1 vendor). Owned findings: 0. Vendor findings: 1.")
          expect(output).not.toContain("not-declared")
          expect(output).not.toContain("d1-excluded")
          yield* run([])
          const refused = yield* Effect.flip(run(["--write", "--workspace", vendor])).pipe(Effect.orDie)
          expect(refused).toBeInstanceOf(RepoError)
        }).pipe(withConsole)
      )
    })
  )

  it.effect(
    "refuses unscoped writes, traversal, symbolic links and an unmatched directory prefix",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const original = json({ ...fields, repository: null })
      yield* inTree(
        {
          "package.json": json({ name: "root", workspaces: ["packages/drivers/*"] }),
          [`${driver}/package.json`]: original,
          "packages/other/package.json": original
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          yield* fs.symlink(repo.join(repo.root, "packages/other"), repo.join(repo.root, "packages/drivers/link"))
          for (const scope of [
            [],
            ["--workspace", "../packages/drivers"],
            ["--workspace", "packages/drivers/d"],
            ["--workspace", "packages/drivers/link"]
          ]) {
            const result = yield* Effect.flip(run(["--write", ...scope])).pipe(Effect.orDie)
            expect(result).toBeInstanceOf(RepoError)
          }
          const originalOwned = yield* repo.text(repo.join(repo.root, driver, "package.json"))
          const originalOutside = yield* repo.text(repo.join(repo.root, "packages/other/package.json"))
          expect(originalOwned).toBe(original)
          expect(originalOutside).toBe(original)
        }).pipe(withConsole, Effect.orDie)
      )
    })
  )
})
