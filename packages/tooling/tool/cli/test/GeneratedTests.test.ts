/**
 * `laws generated`: one process writes every package's generated tests, and refuses in each package what that package's
 * own `encoded:write` and `examples:write` scripts refuse, by the same file and line, without stopping at the first.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Line } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { ExamplesRun } from "../src/commands/Docs/Examples.schema.ts"
import { docsExamples, examplesSentence } from "../src/commands/Docs/Examples.task.ts"
import { EncodedFinding, EncodedRun, encodedTestFile, encodedTests } from "../src/commands/Laws/Encoded.check.ts"
import { generatedTests } from "../src/commands/Laws/GeneratedTests.task.ts"
import { inTree, json, printed } from "./support/tree.ts"

/** A source with one schema whose Encoded is written out, and one example whose fence holds `code`. */
const source = (code: string) =>
  A.join(
    [
      'import * as S from "effect/Schema"',
      "",
      "/**",
      " * A stock code.",
      " *",
      " * **Example** (Reading a code)",
      " *",
      " * ```ts",
      ` * ${code}`,
      " * ```",
      " */",
      "export const Sku = S.String",
      "",
      "export declare namespace Sku {",
      "  export type Encoded = string",
      "}",
      ""
    ],
    "\n"
  )

const scripts = {
  "encoded:write": "beep-cli laws encoded --write --package .",
  "examples:write": "beep-cli docs examples --write --package .",
  test: "vitest run"
}

const packageOf = (input: { readonly name: string; readonly code: string; readonly tsconfig: string }) => ({
  [`packages/${input.name}/package.json`]: json({ name: `@x/${input.name}`, scripts }),
  [`packages/${input.name}/tsconfig.json`]: input.tsconfig,
  [`packages/${input.name}/src/Sku.ts`]: source(input.code)
})

const good = "1 + 1 // => 2"
const tested = json({ include: ["src", "test"] })

/** Four packages: a fence that is no test, a tsconfig that cannot be read, fences nothing would check, and a clean one. */
const tree = {
  ...packageOf({ name: "a", code: "// => 2", tsconfig: tested }),
  ...packageOf({ name: "b", code: good, tsconfig: "{" }),
  ...packageOf({ name: "c", code: good, tsconfig: json({ include: ["src"] }) }),
  ...packageOf({ name: "d", code: good, tsconfig: tested })
}

const folders = ["packages/a", "packages/b", "packages/c", "packages/d"]

const saidOf = (lines: ReadonlyArray<Line>): ReadonlyArray<string> => printed(render((line: Line) => line)(lines))

const refusals = (said: ReadonlyArray<string>): ReadonlyArray<string> => A.filter(said, Str.startsWith("err: "))

/** The generated files there, by path from the root, with what each holds. */
const generatedFiles = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<readonly [string, string]>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const found = yield* Effect.forEach(folders, (folder) => repo.files(repo.join(repo.root, folder, "test")), {
    concurrency: 1
  })
  return yield* Effect.forEach(
    A.sort(A.flatten(found), Str.Order),
    (path) => Effect.map(repo.text(path), (text) => [repo.relative(path, repo.root), text] as const),
    { concurrency: 1 }
  )
})

/** What the one process says of the tree, and the files it leaves. */
const together = inTree(
  tree,
  Effect.gen(function* () {
    const repo = yield* Repo
    yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
    const lines = yield* generatedTests({ write: true })
    return { said: saidOf(lines), files: yield* generatedFiles() }
  })
)

/** What each package's own two scripts say of the same tree, and the files they leave. */
const apart = inTree(
  tree,
  Effect.gen(function* () {
    const repo = yield* Repo
    yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
    const encoded = yield* Effect.forEach(
      folders,
      (folder) =>
        Effect.map(
          encodedTests(EncodedRun.make({ write: true, only: O.some(folder) })),
          A.map(EncodedFinding.encodedSentence)
        ),
      { concurrency: 1 }
    )
    const examples = yield* Effect.forEach(
      folders,
      (folder) =>
        Effect.map(docsExamples(ExamplesRun.make({ write: true, only: O.some(folder) })), A.map(examplesSentence)),
      { concurrency: 1 }
    )
    return { said: saidOf([...A.flatten(encoded), ...A.flatten(examples)]), files: yield* generatedFiles() }
  })
)

describe("laws generated --write", () => {
  it.effect(
    "refuses each package's defect by its file and line, and writes every other package's files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { said, files } = yield* together
      expect(refusals(said)).toEqual([
        "err: examples FAIL  packages/a/src/Sku.ts:9  a // => line must trail a complete statement, on its line or alone on the next; fix the fence, or open it ```ts broken while it fails",
        expect.stringMatching(/^err: examples FAIL {2}packages\/b\/tsconfig\.json {2}could not be read: /),
        "err: examples FAIL  packages/c  no tsconfig of the package includes test, so its examples would not be type-checked; give it one, or open its fences ```ts broken"
      ])
      const paths = A.map(files, ([path]) => path)
      for (const folder of folders) expect(paths).toContain(`${folder}/${encodedTestFile}`)
      expect(paths).toContain("packages/d/test/doc-examples/Sku.1.ts")
      expect(paths).toContain("packages/d/test/doc-examples/Sku.test.ts")
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "says and writes what each package's own two scripts do",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const one = yield* together
      const each = yield* apart
      expect(refusals(one.said)).toEqual(refusals(each.said))
      expect(one.files).toEqual(each.files)
    }),
    { timeout: 60_000 }
  )

  // Two turbo runs of one check may each start this writer, and a law of the first reads what the second still writes.
  it.effect(
    "puts each file in place whole, so a second writer at the same time cuts no file short",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      const found = yield* inTree(
        packageOf({ name: "d", code: good, tsconfig: tested }),
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
          const stale = [encodedTestFile, "test/doc-examples/Sku.1.ts"]
          const kept = yield* Effect.forEach(
            stale,
            Effect.fnUntraced(function* (file, index): Effect.fn.Return<
              string,
              RepoError | PlatformError.PlatformError
            > {
              const path = repo.join(repo.root, "packages/d", file)
              yield* repo.write(path, "stale")
              const link = repo.join(repo.root, `kept.${index}`)
              yield* fs.link(path, link)
              return link
            }),
            { concurrency: 1 }
          )
          yield* Effect.all([generatedTests({ write: true }), generatedTests({ write: true })], { concurrency: 2 })
          const texts = yield* Effect.forEach(kept, repo.text, { concurrency: 1 })
          const after = yield* generatedTests({ write: false })
          return { texts, after: saidOf(after) }
        })
      )
      expect(found.texts).toEqual(["stale", "stale"])
      expect(refusals(found.after)).toEqual([])
    }),
    { timeout: 60_000 }
  )

  it.effect(
    "without --write names each file that is missing, of every package, and writes none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        packageOf({ name: "d", code: good, tsconfig: tested }),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
          const missing = yield* generatedTests({ write: false })
          const there = yield* repo.exists(repo.join(repo.root, "packages/d", encodedTestFile))
          yield* generatedTests({ write: true })
          const again = yield* generatedTests({ write: false })
          return { missing: saidOf(missing), there, again: saidOf(again) }
        })
      )
      expect(refusals(found.missing)).toEqual([
        "err: encoded FAIL  packages/d/test/Encoded.types.test.ts  is missing; run bun run beep laws encoded --write",
        "err: examples FAIL  packages/d/test/doc-examples/Sku.1.ts  is missing, stale or not needed; run bun run beep docs examples --write",
        "err: examples FAIL  packages/d/test/doc-examples/Sku.test.ts  is missing, stale or not needed; run bun run beep docs examples --write",
        "err: examples FAIL  packages/d/test/doc-examples/assert.ts  is missing, stale or not needed; run bun run beep docs examples --write"
      ])
      expect(found.there).toBe(false)
      expect(refusals(found.again)).toEqual([])
    }),
    { timeout: 60_000 }
  )
})
