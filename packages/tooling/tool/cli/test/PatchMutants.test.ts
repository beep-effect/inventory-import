/**
 * `beep mutants patches` on a small patches package written to a temporary repository, with vitest stood in for: the
 * stand-in reads the copied package it is given, as the patch's test would, and fails a test when the guard it reads
 * says yes to everything. Every other step is the real one: the mutants files are found and read, the package and the
 * test folder copied, the change made and parsed with `node --check`, the report read and the line printed. What is
 * held, line for line as the patches package's old `run.py` printed them: the list, an unknown key (exit 1), a baseline
 * that fails (exit 2), and a run with a mutant held, one let through, one that does not apply and one that is no
 * longer code (exit 1).
 *
 * A test may meet the patched package only through others that import it. That case has a stand-in of its own, in which
 * node resolves the imports from the copy.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as TestConsole from "effect/testing/TestConsole"

import type { RepoError } from "../src/Cli.errors.ts"
import { CheckFailed, CheckStopped } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { mutantsCommand } from "../src/commands/Mutants/Mutants.command.ts"
import { TestCase, TestFile, VitestReport } from "../src/commands/Mutants/Mutants.schema.ts"
import { patchMutantsLine, resultOf, timesIn } from "../src/commands/Mutants/PatchMutants.rules.ts"
import { PatchMutantsFinding, PatchRunResult } from "../src/commands/Mutants/PatchMutants.schema.ts"
import type { VitestAnswer, VitestShape } from "../src/commands/Mutants/Vitest.service.ts"
import { Vitest } from "../src/commands/Mutants/Vitest.service.ts"
import { inTree, json } from "./support/tree.ts"

const guard = "export const isGood = (value) => value === 1\n"

const mutantsFile = json({
  package: "guarded",
  mutants: [
    { key: "guard-always", file: "lib/guard.js", old: "value === 1", new: "true", why: "a guard that always says yes" },
    { key: "guard-same", file: "lib/guard.js", old: "value === 1", new: "1 === value", why: "the same guard" },
    { key: "guard-gone", file: "lib/guard.js", old: "value === 2", new: "true", why: "a guard written since" },
    { key: "guard-broken", file: "lib/guard.js", old: "value === 1", new: "value ===", why: "no longer code" }
  ]
})

/** An engine two packages reach, one through the other, and a dependency that is not installed. */
const engineTree = {
  "node_modules/engine/package.json": json({ name: "engine", type: "module" }),
  "node_modules/engine/lib/guard.js": guard,
  "node_modules/library/package.json": json({
    name: "library",
    type: "module",
    exports: "./index.js",
    dependencies: { engine: "1.0.0" }
  }),
  "node_modules/library/index.js": 'export { isGood } from "engine/lib/guard.js"\n',
  "node_modules/shell/package.json": json({
    name: "shell",
    type: "module",
    exports: "./index.js",
    peerDependencies: { library: "1.0.0" }
  }),
  "node_modules/shell/index.js": 'export { isGood } from "library"\n',
  "node_modules/vitest/vitest.mjs": "\n",
  "packages/patches/package.json": json({
    name: "@inventory/patches",
    dependencies: { engine: "1.0.0", library: "1.0.0" },
    devDependencies: { shell: "1.0.0", absent: "1.0.0" }
  }),
  "packages/patches/vitest.config.ts": "export default {}\n",
  "packages/patches/test/engine/01-a-guard/A.test.ts": 'import { isGood } from "shell"\n',
  "packages/patches/test/engine/01-a-guard/mutants.json": json({
    package: "engine",
    mutants: [
      {
        key: "engine-always",
        file: "lib/guard.js",
        old: "value === 1",
        new: "true",
        why: "a guard that always says yes"
      }
    ]
  })
}

const tree = {
  // Node 22, the pinned one, checks a `.js` file as an ES module only when its package says so: with no
  // `package.json`, `node --check` passes a broken `export` line, and the NOT CODE case would read as held.
  "node_modules/guarded/package.json": json({ name: "guarded", type: "module" }),
  "node_modules/guarded/lib/guard.js": guard,
  "node_modules/vitest/vitest.mjs": "\n",
  "packages/patches/package.json": json({ name: "@inventory/patches", dependencies: { guarded: "1.0.0" } }),
  "packages/patches/vitest.config.ts": "export default {}\n",
  "packages/patches/test/guarded/01-a-guard/A.test.ts": "// the patch's test\n",
  "packages/patches/test/guarded/01-a-guard/mutants.json": mutantsFile
}

const passing = (title: string) => TestCase.make({ title, fullName: title, status: "passed" })
const failing = (title: string) => TestCase.make({ title, fullName: title, status: "failed" })

/** Vitest stood in for: two tests, one of which fails when the copied guard says yes to anything. */
const standIn = (baselineFails: boolean) =>
  Layer.effect(
    Vitest,
    Effect.gen(function* () {
      const repo = yield* Repo
      const missing: VitestShape["missing"] = Effect.succeedNone
      const run: VitestShape["run"] = Effect.fn("standIn.run")(function* (request): Effect.fn.Return<
        VitestAnswer,
        RepoError
      > {
        const copied = yield* repo.text(repo.join(request.copy, "node_modules/guarded/lib/guard.js"))
        const sound = (Str.includes("=== 1")(copied) || Str.includes("1 === ")(copied)) && !baselineFails
        const report = VitestReport.make({
          testResults: [
            TestFile.make({
              name: repo.join(request.copy, "A.test.ts"),
              status: sound ? "passed" : "failed",
              message: "",
              assertionResults: [passing("it holds"), sound ? passing("it breaks") : failing("it breaks")]
            })
          ]
        })
        return Vitest.Answer.cases.Completed.make({ report: O.some(report), tail: "", exit: sound ? 0 : 1 })
      })
      return Vitest.of({ missing, run })
    })
  )

/** What a test that imports `shell` prints from a copy: whether the guard it reaches tells 1 from 2. */
const asked = 'import { isGood } from "shell"; process.stdout.write(`${isGood(1) && !isGood(2)}`)'

/**
 * Vitest stood in for on a test that imports `shell`: node itself runs that import in the copy, so each package is
 * found where a real test finds it, in the copy or in the repository's install.
 */
const throughShell = Layer.effect(
  Vitest,
  Effect.gen(function* () {
    const repo = yield* Repo
    const missing: VitestShape["missing"] = Effect.succeedNone
    const run: VitestShape["run"] = Effect.fn("throughShell.run")(function* (request): Effect.fn.Return<
      VitestAnswer,
      RepoError
    > {
      const answer = yield* repo.run("node", ["--input-type=module", "--eval", asked], { cwd: request.copy })
      const sound = answer.stdout === "true"
      const report = VitestReport.make({
        testResults: [
          TestFile.make({
            name: repo.join(request.copy, "A.test.ts"),
            status: sound ? "passed" : "failed",
            message: "",
            assertionResults: [sound ? passing("it holds") : failing("it holds")]
          })
        ]
      })
      return Vitest.Answer.cases.Completed.make({ report: O.some(report), tail: "", exit: sound ? 0 : 1 })
    })
    return Vitest.of({ missing, run })
  })
)

/** Runs `beep mutants patches <args>` in the tree: what it printed, and how it ended. */
const run = ({
  args,
  files = tree,
  vitest = standIn(false)
}: {
  readonly args: ReadonlyArray<string>
  readonly files?: Readonly<Record<string, string>>
  readonly vitest?: ReturnType<typeof standIn>
}) =>
  inTree(
    files,
    Effect.gen(function* () {
      const services = yield* vitest.pipe(Layer.merge(TestConsole.layer), Layer.build)
      const exit = yield* Command.runWith(Command.make("beep").pipe(Command.withSubcommands([mutantsCommand])), {
        version: "0.0.0"
      })(["mutants", "patches", ...args]).pipe(Effect.provideContext(services), Effect.result)
      const lines = yield* TestConsole.logLines.pipe(Effect.provideContext(services))
      return { exit, printed: A.map(lines, (line) => `${line}`) }
    })
  )

describe("mutants patches", () => {
  it.effect(
    "lists each mutant with its folder and reason, and runs nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { exit, printed } = yield* run({ args: ["--list", "--only", "guard-always,guard-same"] })
      expect(Result.isSuccess(exit)).toBe(true)
      expect(printed).toEqual([
        "guard-always                 test/guarded/01-a-guard  a guard that always says yes",
        "guard-same                   test/guarded/01-a-guard  the same guard"
      ])
    })
  )

  it.effect(
    "refuses a key no mutant has, with exit 1",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { exit, printed } = yield* run({ args: ["--only", "guard-always,nope,also-not"] })
      assertFailure(exit, CheckFailed.make({}))
      expect(printed).toEqual(["mutants: no mutant named nope, also-not"])
    })
  )

  it.effect(
    "stops with exit 2 when the unchanged copy does not pass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { exit, printed } = yield* run({ args: [], vitest: standIn(true) })
      assertFailure(exit, CheckStopped.make({}))
      expect(printed).toEqual([
        "mutants: test/guarded/01-a-guard does not pass in an unchanged copy ((1, 1)): nothing can be said of its mutants"
      ])
    })
  )

  it.effect(
    "says each mutant held, let through, not applied or not code, and fails when one is not held",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { exit, printed } = yield* run({ args: [] })
      assertFailure(exit, CheckFailed.make({}))
      expect(printed).toEqual([
        "baseline  test/guarded/01-a-guard: 2 tests pass in an unchanged copy",
        "held          guard-always: 1 of 2 tests fail",
        "LET THROUGH   guard-same: the same guard",
        "NOT APPLIED   guard-gone: its old text is in lib/guard.js 0 times, not once",
        "NOT CODE      guard-broken: lib/guard.js no longer parses",
        "mutants failed: 1 of 4 held by the patch's test"
      ])
    })
  )

  it.effect(
    "passes when every mutant chosen is held",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { exit, printed } = yield* run({ args: ["--only", "guard-always"] })
      expect(Result.isSuccess(exit)).toBe(true)
      expect(A.takeRight(printed, 1)).toEqual(["mutants OK  1 of 1 held by the patch's test"])
    })
  )

  it.effect(
    "holds a mutant of a package its test meets only through the packages that import it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { exit, printed } = yield* run({ args: [], files: engineTree, vitest: throughShell })
      expect(printed).toEqual([
        "baseline  test/engine/01-a-guard: 1 tests pass in an unchanged copy",
        "held          engine-always: 1 of 1 tests fail",
        "mutants OK  1 of 1 held by the patch's test"
      ])
      assertSuccess(exit, undefined)
    })
  )
})

describe("mutants patches, its rules", () => {
  it("counts the old text as Python's str.count does", () => {
    expect(timesIn("a.a.a", ".")).toBe(2)
    expect(timesIn("aaaa", "aa")).toBe(2)
  })

  it("gives no result for a file that ran no test", () => {
    const empty = TestFile.make({ name: "a", status: "failed", message: "did not load", assertionResults: [] })
    assertNone(resultOf(VitestReport.make({ testResults: [empty] })))
  })

  it("prints a missing result as Python printed None", () => {
    const failed = PatchMutantsFinding.cases.BaselineFailed
    expect(patchMutantsLine(failed.make({ folder: "f", result: O.none() }))).toBe(
      "mutants: f does not pass in an unchanged copy (None): nothing can be said of its mutants"
    )
    expect(
      patchMutantsLine(failed.make({ folder: "f", result: O.some(PatchRunResult.make({ failed: 0, passed: 0 })) }))
    ).toBe("mutants: f does not pass in an unchanged copy ((0, 0)): nothing can be said of its mutants")
  })
})
