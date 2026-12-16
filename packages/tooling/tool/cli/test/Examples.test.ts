/**
 * The example runner: the `ts` fences of a doc block found with their titles and how they run, each made a module
 * whose `// =>` lines are assertions, each package's written under its tests, and a fence whose `// =>` line is wrong
 * failing the tests that run it.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { fenceModule, fencesAmong, testName } from "../src/commands/Docs/Examples.rules.ts"
import { ExamplesRun } from "../src/commands/Docs/Examples.schema.ts"
import { docsExamples, examplesSentence } from "../src/commands/Docs/Examples.task.ts"
import { linesOf } from "../src/commands/Laws/internal/lines.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { inTree, json, printed } from "./support/tree.ts"

/** A source whose doc block holds one example, its fence opened with `info` and its code `code`. */
const example = (input: { readonly info: string; readonly code: ReadonlyArray<string> }) =>
  A.join(
    [
      "/**",
      " * Adds one.",
      " *",
      " * **Example** (Add one)",
      " *",
      ` * \`\`\`${input.info}`,
      ...A.map(input.code, (line) => (Str.isEmpty(line) ? " *" : ` * ${line}`)),
      " * ```",
      " */",
      "export const addOne = (n: number): number => n + 1",
      ""
    ],
    "\n"
  )

const fences = (source: string) => fencesAmong(parsedAs({ file: "a.ts", source }).comments, linesOf(source))

const module = (code: string) =>
  Result.map(
    fenceModule({ source: "src/a.ts", line: 7, code, helperFrom: "../assert.ts", rebase: (s) => `../../src/${s}` }),
    (made) => made.text
  )

describe("the fences of a doc block", () => {
  it("reads each ts fence with its title, its first line of code and how it runs", () => {
    const source = A.join(
      [
        "/**",
        " * Two examples and a loose fence.",
        " *",
        " * **Example** (Add one)",
        " *",
        " * ```ts",
        " * addOne(1) // => 2",
        " * ```",
        " *",
        " * **Example (Needs a database)**",
        " *",
        " * ```ts check",
        " * const rows = yield* sql`select 1`",
        " * ```",
        " *",
        " * ```ts broken",
        " * nothing()",
        " * ```",
        " *",
        " * ```sh",
        " * bun run test",
        " * ```",
        " */",
        "export const addOne = (n: number): number => n + 1",
        ""
      ],
      "\n"
    )
    const found = A.map(fences(source), ({ fence }) => ({
      line: fence.line,
      title: fence.title,
      mode: fence.mode,
      code: fence.code
    }))
    expect(found).toEqual([
      { line: 7, title: O.some("Add one"), mode: "Run", code: "addOne(1) // => 2" },
      { line: 13, title: O.some("Needs a database"), mode: "Check", code: "const rows = yield* sql`select 1`" },
      { line: 17, title: O.none(), mode: "Broken", code: "nothing()" }
    ])
    expect(A.map(fences(source), ({ fence }) => testName(fence))).toEqual([
      "Add one (line 7)",
      "Needs a database (line 13)",
      "line 17"
    ])
  })

  it("reads no fence of a line comment or of another language", () => {
    expect(fences("// ```ts\n// a // => 1\n// ```\nexport const a = 1\n")).toEqual([])
    expect(fences(example({ info: "js", code: ["a // => 1"] }))).toEqual([])
  })
})

describe("a fence as a module", () => {
  it("makes a // => line on an expression an assertion of its value, and on a const an assertion of the name", () => {
    const made = module(
      A.join(['import { addOne } from "./a.ts"', "", "addOne(1) // => 2", "const two = addOne(1) // => 2", "two"], "\n")
    )
    assertSuccess(made, made.pipe(Result.getOrElse(() => "")))
    const text = made.pipe(Result.getOrElse(() => ""))
    expect(text).toContain('import { addOne } from "../../src/./a.ts"')
    expect(text).toContain('__docAssert0({ place: "src/a.ts:9", actual: addOne(1), expected: 2 });')
    expect(text).toContain('const two = addOne(1)\n__docAssert0({ place: "src/a.ts:10", actual: two, expected: 2 });')
    expect(text).toContain('import { assertEquals as __docAssert0 } from "../assert.ts"')
    expect(text).toContain("from the fence at src/a.ts:7")
  })

  it("reads a // => line alone on the line after a statement as that statement's assertion", () => {
    const text = module(A.join(["addOne(1)", "// => 2"], "\n")).pipe(Result.getOrElse(() => ""))
    expect(text).toContain('__docAssert0({ place: "src/a.ts:8", actual: addOne(1), expected: 2 });')
    assertFailure(
      module(A.join(["addOne(1)", "", "// => 2"], "\n")),
      "a // => line must trail a complete statement, on its line or alone on the next"
    )
  })

  it("leaves a fence with no // => line as written, with no assertion imported", () => {
    const made = module("const a = 1\nexport { a }")
    const text = made.pipe(Result.getOrElse(() => ""))
    assertSuccess(made, text)
    expect(text).toContain("\nconst a = 1\nexport { a }\n")
    expect(text).not.toContain("assertEquals")
  })

  it("refuses a // => line that trails nothing it can assert, or sits in an if with no braces", () => {
    assertFailure(module("// => 1"), "a // => line must trail a complete statement, on its line or alone on the next")
    assertFailure(
      module("if (true) addOne(1) // => 2"),
      "a // => line inside an if or a loop needs braces around its statement"
    )
    assertFailure(
      module("let a = 1 // => 1"),
      "a // => line trails an expression statement, or a const that binds one name to a value, and nothing else"
    )
    assertFailure(module("a // => )"), "the value after // => does not parse: )")
  })
})

/** A package `a` with tests whose source holds `source`, and a package `b` with no example. */
const tree = (source: string) => ({
  "packages/a/package.json": json({ name: "@x/a", scripts: { test: "vitest run" } }),
  "packages/a/tsconfig.json": json({ include: ["src", "test"] }),
  "packages/a/src/a.ts": source,
  "packages/b/package.json": json({ name: "@x/b" }),
  "packages/b/src/b.ts": "export const b = 1\n"
})

/** Runs the writer in the tree and says what it printed and which files it left under package a's tests. */
const writing = Effect.fnUntraced(function* (
  run: ExamplesRun
): Effect.fn.Return<{ readonly said: ReadonlyArray<string>; readonly files: ReadonlyArray<string> }, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
  const found = yield* docsExamples(run)
  const files = yield* repo.files(repo.join(repo.root, "packages/a/test/doc-examples"))
  return {
    said: printed(render(examplesSentence)(found)),
    files: A.sort(
      A.map(files, (file) => repo.relative(file, repo.root)),
      Str.Order
    )
  }
})

const passing = example({ info: "ts", code: ['import { addOne } from "./a.ts"', "", "addOne(1) // => 2"] })

describe("docs examples", () => {
  it.effect(
    "writes a module for each fence and a test file that runs those that run, and nothing for a broken one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const written = yield* inTree(
        {
          ...tree(passing),
          "packages/a/src/extra.d.ts": Str.replace(
            "export const addOne = (n: number): number => n + 1",
            "export declare const addOne: (n: number) => number"
          )(passing)
        },
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(written.files).toEqual([
        "packages/a/test/doc-examples/a.1.ts",
        "packages/a/test/doc-examples/a.test.ts",
        "packages/a/test/doc-examples/assert.ts"
      ])
      expect(written.said).toContain(
        "out: examples:write OK  every ts fence of a doc block is a test: 1 run and 0 type-checked only (ts check) in 1 packages; 0 wait in their ledger (ts broken); the kit's hashed files are not read"
      )
      const checked = yield* inTree(
        tree(example({ info: "ts check", code: ["addOne(1)"] })),
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(checked.files).toEqual(["packages/a/test/doc-examples/a.1.ts", "packages/a/test/doc-examples/assert.ts"])
      const broken = yield* inTree(
        tree(example({ info: "ts broken", code: ["nothing()"] })),
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(broken.files).toEqual([])
    })
  )

  it.effect(
    "replaces obsolete examples with a cacheable empty result for a workspace that runs the task",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = ExamplesRun.make({ write: true, only: O.some("packages/a") })
      const result = yield* inTree(
        {
          ...tree("export const a = 1\n"),
          "packages/a/package.json": json({
            name: "@x/a",
            scripts: { "examples:write": "beep-cli docs examples --write --package ." }
          }),
          "packages/a/test/doc-examples/a.test.ts": "// obsolete\n"
        },
        writing(run)
      )
      expect(result.files).toEqual(["packages/a/test/doc-examples/empty.txt"])
    })
  )

  it.effect(
    "without --write says what is missing, and refuses a fence it cannot make a test",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const missing = yield* inTree(tree(passing), writing(ExamplesRun.make({ write: false, only: O.none() })))
      expect(missing.said).toContain(
        "err: examples FAIL  packages/a/test/doc-examples/a.1.ts  is missing, stale or not needed; run bun run beep docs examples --write"
      )
      expect(missing.files).toEqual([])
      const refused = yield* inTree(
        tree(example({ info: "ts", code: ["// => 2"] })),
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(refused.said).toContain(
        "err: examples FAIL  packages/a/src/a.ts:7  a // => line must trail a complete statement, on its line or alone on the next; fix the fence, or open it ```ts broken while it fails"
      )
    })
  )

  it.effect(
    "refuses the fences of a package whose type-check does not read its tests, or that has no tests to run them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const unchecked = yield* inTree(
        { ...tree(passing), "packages/a/tsconfig.json": json({ include: ["src"] }) },
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(unchecked.said).toContain(
        "err: examples FAIL  packages/a  no tsconfig of the package includes test, so its examples would not be type-checked; give it one, or open its fences ```ts broken"
      )
      expect(unchecked.files).toEqual([])
      const unrun = yield* inTree(
        { ...tree(passing), "packages/a/package.json": json({ name: "@x/a" }) },
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(unrun.said).toContain(
        "err: examples FAIL  packages/a  the package has no test script, so its examples would not run; give it one, or open its fences ```ts broken"
      )
      const checkOnly = yield* inTree(
        {
          ...tree(example({ info: "ts check", code: ["addOne(1)"] })),
          "packages/a/package.json": json({ name: "@x/a" })
        },
        writing(ExamplesRun.make({ write: true, only: O.none() }))
      )
      expect(checkOnly.files).toEqual(["packages/a/test/doc-examples/a.1.ts", "packages/a/test/doc-examples/assert.ts"])
    })
  )

  it.effect(
    "with --package writes the package it is run in, and says a folder that holds no package",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const only = yield* inTree(
        tree(passing),
        writing(ExamplesRun.make({ write: true, only: O.some(".") })),
        "packages/b"
      )
      expect(only.files).toEqual([])
      const none = yield* inTree(tree(passing), writing(ExamplesRun.make({ write: true, only: O.some("packages/c") })))
      expect(none.said).toEqual(["err: examples FAIL  packages/c holds no package, so no example was written"])
    })
  )
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("a fence run by vitest", (it) => {
  /** The tests of package a, written from `source` and run by the repository's vitest, with what it printed. */
  const ran = Effect.fnUntraced(function* (
    source: string
  ): Effect.fn.Return<{ readonly code: number; readonly output: string }, RepoError, Repo> {
    const real = yield* Repo
    return yield* inTree(
      tree(source),
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
        yield* docsExamples(ExamplesRun.make({ write: true, only: O.none() }))
        // The two packages the written tests import, from the repository's own installation.
        yield* repo.write(repo.join(repo.root, "node_modules/.keep"), "")
        yield* Effect.forEach(
          ["effect", "vitest"],
          (name) =>
            repo.run("ln", [
              "-s",
              real.join(real.root, "node_modules", name),
              repo.join(repo.root, "node_modules", name)
            ]),
          { concurrency: 1, discard: true }
        )
        const answer = yield* repo.run(
          real.join(real.root, "node_modules/.bin/vitest"),
          ["run", "--root", "packages/a"],
          {
            cwd: repo.root
          }
        )
        return { code: answer.code, output: `${answer.stdout}\n${answer.stderr}` }
      })
    )
  })

  it.effect(
    "passes a fence whose // => line holds, and fails one whose // => line is wrong",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const held = yield* ran(passing)
      expect(held.code).toBe(0)
      const wrong = yield* ran(
        example({ info: "ts", code: ['import { addOne } from "./a.ts"', "", "addOne(1) // => 3"] })
      )
      expect(wrong.code).not.toBe(0)
      expect(wrong.output).toContain("Add one (line 7)")
      expect(wrong.output).toContain("expected 2 to strictly equal 3")
    }),
    { timeout: 120_000 }
  )

  it.effect(
    "fails a fence whose // => line never runs, and passes one whose // => line runs inside a function it calls",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const never = yield* ran(
        example({
          info: "ts",
          code: ['import { addOne } from "./a.ts"', "", "const never = () => {", "  addOne(1) // => 3", "}"]
        })
      )
      expect(never.code).not.toBe(0)
      expect(never.output).toContain("packages/a/src/a.ts:10 never ran")
      const guarded = yield* ran(
        example({
          info: "ts",
          code: ['import { addOne } from "./a.ts"', "", "if (addOne(1) === 3) {", "  addOne(1) // => 3", "}"]
        })
      )
      expect(guarded.code).not.toBe(0)
      expect(guarded.output).toContain("packages/a/src/a.ts:10 never ran")
      const called = yield* ran(
        example({
          info: "ts",
          code: ['import { addOne } from "./a.ts"', "", "const once = () => {", "  addOne(1) // => 2", "}", "once()"]
        })
      )
      expect(called.code).toBe(0)
    }),
    { timeout: 120_000 }
  )
})
