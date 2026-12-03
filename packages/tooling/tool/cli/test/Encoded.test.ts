/**
 * `laws encoded --package`: a package's own turbo task writes its drift test and no other package's (goals/ci-cache,
 * step 7), and a folder that holds no package is said.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { EncodedRun, encodedSentence, encodedTestFile, encodedTests } from "../src/commands/Laws/Encoded.check.ts"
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
  return { report: render(encodedSentence)(found), a, b }
})

describe("laws encoded --package", () => {
  it.effect(
    "writes the drift test of the package it is run in, and no other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const result = yield* inTree(tree, writing(O.some(".")), "packages/a")
      expect(result.a).toBe(true)
      expect(result.b).toBe(false)
      expect(printed(result.report)).toEqual([
        "out: encoded:write wrote packages/a/test/Encoded.types.test.ts",
        "out: encoded:write OK  each written-out Encoded has its drift test: 1 in 1 packages (.agents/, .codex/, scratchpad/, vendor/ and the kit's hashed files are not read)"
      ])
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
