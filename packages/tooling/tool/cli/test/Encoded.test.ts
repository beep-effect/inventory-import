/**
 * `laws encoded`: with `--package` it writes that package's drift test and no other's, and a folder that holds no
 * package is said; over every package, one it cannot read hides no other.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import {
  EncodedFinding,
  EncodedRun,
  driftTest,
  encodedTestFile,
  encodedTests
} from "../src/commands/Laws/Encoded.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

/** A package whose one schema writes its Encoded out. */
const written = (name: string) => ({
  [`packages/${name}/package.json`]: json({ name: `@x/${name}` }),
  [`packages/${name}/src/Sku.ts`]: A.join(
    [
      'import * as S from "effect/Schema"',
      "",
      "export const Sku = S.String",
      "",
      "export declare namespace Sku {",
      "  export type Encoded = string",
      "}",
      ""
    ],
    "\n"
  )
})

const tree = { ...written("a"), ...written("b") }

/** Runs the law with `only` from where the test started, in a folder made a repository, and says what is there. */
const writing = Effect.fnUntraced(function* (
  only: O.Option<string>
): Effect.fn.Return<{ readonly report: Report; readonly a: boolean; readonly b: boolean }, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
  const found = yield* encodedTests(EncodedRun.make({ write: true, only }))
  const a = yield* repo.exists(repo.join(repo.root, "packages/a", encodedTestFile))
  const b = yield* repo.exists(repo.join(repo.root, "packages/b", encodedTestFile))
  return { report: render(EncodedFinding.encodedSentence)(found), a, b }
})

describe("laws encoded --package", () => {
  it.effect(
    "writes the drift test as generated and starts no formatter, since git ignores the file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const text = yield* inTree(
        { ...written("a"), "node_modules/.bin/oxfmt": "a formatter that cannot run" },
        Effect.gen(function* () {
          yield* writing(O.some("packages/a"))
          const repo = yield* Repo
          return yield* repo.text(repo.join(repo.root, "packages/a", encodedTestFile))
        })
      )
      expect(O.some(text)).toEqual(driftTest([{ file: "src/Sku.ts", from: "../src/Sku.ts", names: ["Sku"] }]))
    })
  )

  it.effect(
    "writes an import-free module when a configured package has no test runner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {
          "packages/a/package.json": json({
            name: "@x/a",
            scripts: { "encoded:write": "beep-cli laws encoded --write --package ." }
          })
        },
        Effect.gen(function* () {
          yield* writing(O.some("."))
          const repo = yield* Repo
          return yield* repo.text(repo.join(repo.root, "packages/a", encodedTestFile))
        }),
        "packages/a"
      )
      expect(result).toContain("export {}")
      expect(result).not.toContain("import")
    })
  )

  it.effect(
    "replaces obsolete comparisons with a cacheable skipped test for a configured package",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        {
          ...written("a"),
          "packages/a/package.json": json({
            name: "@x/a",
            scripts: { "encoded:write": "beep-cli laws encoded --write --package .", test: "vitest run" }
          })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const first = yield* writing(O.some("."))
          const path = repo.join(repo.root, "packages/a", encodedTestFile)
          const before = yield* repo.text(path)
          yield* repo.write(repo.join(repo.root, "packages/a/src/Sku.ts"), "export {}\n")
          const empty = yield* writing(O.some("."))
          const after = yield* repo.text(path)
          const again = yield* encodedTests(EncodedRun.make({ write: false, only: O.none() }))
          return { first, before, empty, after, again }
        }),
        "packages/a"
      )
      expect(result.first.a).toBe(true)
      expect(result.before).toContain("M0.Sku.Encoded")
      expect(result.empty.a).toBe(true)
      expect(result.after).toContain('it.skip("this package has no written-out Encoded types")')
      expect(result.after).not.toContain("Sku")
      expect(result.again).toEqual([EncodedFinding.cases.Clean.make({ packages: 0, schemas: 0 })])
    })
  )

  it.effect(
    "writes the drift test of the package it is run in, and no other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(tree, writing(O.some(".")), "packages/a")
      expect(result.a).toBe(true)
      expect(result.b).toBe(false)
      expect(printed(result.report)).toEqual([
        "out: encoded:write wrote packages/a/test/Encoded.types.test.ts",
        "out: encoded:write OK  each written-out Encoded has its drift test: 1 in 1 packages (.agents/, .codex/, vendor/ and the kit's hashed files are not read)"
      ])
    })
  )

  it.effect(
    "names a package it cannot read and still writes the others' drift tests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          // A folder where package a's drift test goes: it can be neither read nor replaced.
          yield* repo.write(repo.join(repo.root, "packages/a", encodedTestFile, "inside.txt"), "")
          return yield* writing(O.none())
        })
      )
      expect(result.b).toBe(true)
      const lines = printed(result.report)
      expect(lines).toContain("out: encoded:write wrote packages/b/test/Encoded.types.test.ts")
      expect(A.filter(lines, Str.startsWith("err: "))).toEqual([
        expect.stringMatching(
          /^err: encoded FAIL {2}packages\/a\/test\/Encoded\.types\.test\.ts {2}could not be read: /
        )
      ])
      // A run that read less than it was asked for never says that every drift test is there.
      expect(A.some(lines, Str.includes("encoded:write OK"))).toBe(false)
    })
  )

  it.effect(
    "keeps nested packages and declaration files out of the selected package's comparisons",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const only = O.some("packages/a")
      const fixture = {
        ...written("a"),
        ...written("a/src/nested"),
        "packages/a/src/Header.d.ts": "export declare namespace Header { export type Encoded = string }"
      }
      const output = yield* inTree(
        fixture,
        Effect.gen(function* () {
          yield* writing(only)
          const repo = yield* Repo
          const generated = yield* repo.text(repo.join(repo.root, "packages/a", encodedTestFile))
          const nested = yield* repo.exists(repo.join(repo.root, "packages/a/src/nested", encodedTestFile))
          return { generated, nested }
        })
      )
      expect(output.generated).toContain("M0.Sku.Encoded")
      expect(output.generated).not.toContain("nested")
      expect(output.generated).not.toContain("Header")
      expect(output.nested).toBe(false)
    })
  )

  it.effect(
    "writes every package's without it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(tree, writing(O.none()))
      expect(result.a).toBe(true)
      expect(result.b).toBe(true)
    })
  )

  it.effect(
    "says a folder that holds no package, and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(tree, writing(O.some("packages/none")))
      expect(result.a).toBe(false)
      expect(result.b).toBe(false)
      expect(printed(result.report)).toEqual([
        "err: encoded FAIL  packages/none holds no package, so no drift test was checked"
      ])
    })
  )
})
