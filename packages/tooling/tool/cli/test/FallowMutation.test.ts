import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { RunnerLine } from "../src/commands/Ci/Ci.schema.ts"
import {
  fallowGroupStep,
  fallowMutationStep,
  mutationSeconds,
  mutationStop
} from "../src/commands/Ci/FallowMutation.task.ts"
import { Runner } from "../src/commands/Ci/Runner.service.ts"
import type { Tree } from "./support/tree.ts"
import { inGitTree, inTree, json } from "./support/tree.ts"

const root = "packages/usage/domain"

/** A runner that keeps what a step hands it. */
const keeping = () => {
  const outputs: Array<readonly [string, string]> = []
  const summaries: Array<string> = []
  const runner = Runner.of({
    output: Effect.fn("Runner.output")((lines: ReadonlyArray<RunnerLine>) =>
      Effect.sync(() => {
        outputs.push(
          ...A.map(
            lines,
            RunnerLine.match({
              Plain: ({ name, value }) => [name, value] as const,
              Secret: ({ name }) => [name, "secret"] as const
            })
          )
        )
      })
    ),
    env: Effect.fn("Runner.env")(() => Effect.void),
    summary: Effect.fn("Runner.summary")((markdown: string) =>
      Effect.sync(() => {
        summaries.push(markdown)
      })
    )
  })
  return { outputs, summaries, runner }
}

const lockOf = (input: { readonly effect: string; readonly range: string }) =>
  json({
    lockfileVersion: 3,
    workspaces: { [root]: { name: "@inventory/usage-domain", dependencies: { effect: input.range } } },
    overrides: {},
    packages: {
      "@inventory/kernel": ["@inventory/kernel@workspace:packages/kernel"],
      effect: [`effect@${input.effect}`, "", {}, "sha512-a"]
    }
  })

const base: Tree = {
  "bun.lock": lockOf({ effect: "4.0.0", range: "^4.0.0" }),
  "docs/note.md": "The note.",
  "vitest.shared.ts": "export const limits = {}",
  [`${root}/package.json`]: json({
    name: "@inventory/usage-domain",
    dependencies: { "@inventory/kernel": "workspace:*" }
  }),
  [`${root}/src/Day.ts`]: "export const day = 1",
  [`${root}/test/Day.test.ts`]: 'import note from "../../../../docs/note.md?raw"\nexport const read = note',
  [`${root}/test/Day.prove.test.ts`]: 'const here = new URL("./Day.lock.json", import.meta.url)',
  "packages/kernel/package.json": json({
    name: "@inventory/kernel",
    dependencies: { "@inventory/words": "workspace:*" }
  }),
  "packages/kernel/src/Id.ts": "export const id = 1",
  "packages/words/package.json": json({ name: "@inventory/words" }),
  "packages/words/src/Word.ts": "export const word = 1",
  "packages/other/package.json": json({ name: "@inventory/other" }),
  "packages/other/src/Other.ts": "export const other = 1"
}

/** What `ci fallow-group usage-1` hands the runner in the repository with `change` made to it. */
const groupOutputs = (change: Tree) =>
  inGitTree(
    { ...base, ...change },
    Effect.gen(function* () {
      const { outputs, runner } = keeping()
      yield* fallowGroupStep("usage-1").pipe(Effect.provideService(Runner, runner))
      return R.fromEntries(outputs)
    })
  )

describe("the name a mutation group's answers are saved under", () => {
  it.effect(
    "changes with each input Fallow's own keys leave out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const before = yield* groupOutputs({})
      expect(before.root).toBe(root)
      expect(before.key).toMatch(/^fallow-mutation-usage-1-[0-9a-f]{64}$/)
      expect(before.restore).toBe(`${before.key}-`)
      const changes: ReadonlyArray<Tree> = [
        { "bun.lock": lockOf({ effect: "4.0.1", range: "^4.0.0" }) },
        { "docs/note.md": "Another note." },
        { "vitest.shared.ts": "export const limits = { maxWorkers: 1 }" },
        { "packages/patches/effect.patch": "a patch" },
        { "packages/kernel/src/Id.ts": "export const id = 2" },
        { "packages/words/src/Word.ts": "export const word = 2" },
        { [`${root}/vitest.config.ts`]: "export default {}" },
        { [`${root}/test/Day.lock.json`]: "{}" }
      ]
      const after = yield* Effect.forEach(changes, groupOutputs, { concurrency: 1 })
      const keys = A.map(after, (outputs) => outputs.key)
      expect(A.dedupe([before.key, ...keys])).toHaveLength(changes.length + 1)
    })
  )

  it.effect(
    "stays for the package's own code, which Fallow's keys hold, a range, and a package it does not depend on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const before = yield* groupOutputs({})
      const changes: ReadonlyArray<Tree> = [
        { [`${root}/src/Day.ts`]: "export const day = 2" },
        { "bun.lock": lockOf({ effect: "4.0.0", range: "~4.0.0" }) },
        { "packages/other/src/Other.ts": "export const other = 2" }
      ]
      const after = yield* Effect.forEach(changes, groupOutputs, { concurrency: 1 })
      expect(after).toEqual(A.map(changes, () => before))
    })
  )

  it.effect(
    "restores nothing while a file may read another in a way the name cannot hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const before = yield* groupOutputs({})
      const readers = [
        'import * as Fs from "node:fs"',
        'import * as FileSystem from "effect/FileSystem"',
        'const here = new URL("./Day.json", import.meta.url)',
        "const late = (name: string) => import(name)",
        'import words from "@inventory/words/words.md?raw"'
      ]
      const after = yield* Effect.forEach(readers, (text) => groupOutputs({ [`${root}/test/Read.test.ts`]: text }), {
        concurrency: 1
      })
      expect(A.map(after, (outputs) => outputs.restore)).toEqual(A.map(readers, () => ""))
      expect(A.map(after, (outputs) => outputs.key)).not.toContain(before.key)
      const named = yield* groupOutputs({ [`${root}/test/Read.test.ts`]: 'const late = () => import("../src/Day.ts")' })
      expect(named).toEqual(before)
    })
  )

  it.effect(
    "refuses a group that does not exist",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const refused = yield* Effect.flip(
        inTree(base, fallowGroupStep("usage-9").pipe(Effect.provideService(Runner, keeping().runner)))
      )
      expect(refused.message).toContain("No mutation group is named usage-9")
    })
  )
})

const counts = {
  total: 10,
  killed: 5,
  timeout: 1,
  survived: 2,
  no_coverage: 2,
  pending: 0,
  flaky: 0,
  runtime_error: 0,
  pruned: 0
}

const reportOf = ({
  status,
  reasons = [],
  changed = {},
  unmatched = []
}: {
  readonly status: string
  readonly reasons?: ReadonlyArray<string>
  readonly changed?: Partial<typeof counts>
  readonly unmatched?: ReadonlyArray<string>
}) =>
  json({
    completion: { status, reasons },
    summary: { counts: { ...counts, ...changed }, score: 0.7 },
    unmatched_paths: unmatched
  })

/**
 * Runs `ci fallow-mutation usage-1 out.json` over a fallow that writes `report`, if any, and ends with `code`: whether
 * the step passed, what it put in the summary, and what fallow was asked. A report of an earlier run is there before.
 */
const mutated = (input: { readonly report: O.Option<string>; readonly code: number }) =>
  inTree(
    { "out.json": reportOf({ status: "complete" }) },
    Effect.gen(function* () {
      const repo = yield* Repo
      const { runner, summaries } = keeping()
      const asked: Array<string> = []
      const answered = Effect.fnUntraced(function* (
        args: ReadonlyArray<string>
      ): Effect.fn.Return<ReturnType<typeof toolAnswer>, RepoError> {
        asked.push(...args)
        yield* input.report.pipe(
          O.toArray,
          Effect.forEach((text) => repo.write(repo.resolve("out.json"), text), {
            concurrency: 1
          })
        )
        return toolAnswer({ code: input.code, stdout: "", stderr: "it broke", bytes: new Uint8Array() })
      })
      const fallow = Repo.of({
        ...repo,
        run: dual(
          (args) => P.isString(args[0]),
          (_: string, args: ReadonlyArray<string>) => answered(args)
        )
      })
      const ended = yield* Effect.exit(
        fallowMutationStep({ id: "usage-1", report: "out.json" }).pipe(
          Effect.provideService(Repo, fallow),
          Effect.provideService(Runner, runner)
        )
      )
      return { passed: Exit.isSuccess(ended), said: A.join(summaries, ""), asked }
    })
  )

/**
 * Runs `ci fallow-mutation usage-1 out.json` over a fallow that does not end by itself, until the step stops it; told to
 * end, it writes `report`, if any.
 */
const stopped = Effect.fnUntraced(function* (
  report: O.Option<string>
): Effect.fn.Return<{ readonly passed: boolean; readonly said: string }, RepoError> {
  const started = yield* Deferred.make<void>()
  const { runner, summaries } = keeping()
  const step = inTree(
    {},
    Effect.gen(function* () {
      const repo = yield* Repo
      const leave = O.match(report, {
        onNone: () => Effect.void,
        onSome: (text) => Effect.ignore(repo.write(repo.resolve("out.json"), text))
      })
      const endless = Repo.of({
        ...repo,
        run: dual(
          (args) => P.isString(args[0]),
          (_: string, __: ReadonlyArray<string>) =>
            Deferred.succeed(started, undefined).pipe(
              Effect.andThen(Effect.never),
              Effect.onInterrupt(() => leave)
            )
        )
      })
      return yield* Effect.exit(
        fallowMutationStep({ id: "usage-1", report: "out.json" }).pipe(
          Effect.provideService(Repo, endless),
          Effect.provideService(Runner, runner)
        )
      )
    })
  )
  const fiber = yield* Effect.forkChild(step)
  yield* Deferred.await(started)
  yield* Effect.yieldNow
  yield* TestClock.adjust(mutationStop)
  const ended = yield* Fiber.join(fiber)
  return { passed: Exit.isSuccess(ended), said: A.join(summaries, "") }
})

describe("a mutation group's run", () => {
  it.effect(
    "asks fallow for the group's files alone, within its time, and calls a finished one complete",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { asked, passed, said } = yield* mutated({ report: O.some(reportOf({ status: "complete" })), code: 0 })
      assertTrue(passed)
      expect(said).toContain("usage-1: complete. Each of its 10 edits has an answer")
      expect(asked).not.toContain("--all")
      expect(A.takeRight(asked, 1)).toEqual(["src/Allowance/AllowanceDays.view.ts"])
      expect(A.join(asked, " ")).toContain(`--root ${root} `)
      expect(A.join(asked, " ")).toContain(`--time-budget ${mutationSeconds}s `)
    })
  )

  it.effect(
    "says a run whose time was up is unfinished, with how many edits wait",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = reportOf({ status: "partial", reasons: ["time-budget"], changed: { killed: 1, pending: 4 } })
      const { passed, said } = yield* mutated({ report: O.some(report), code: 0 })
      assertTrue(passed)
      expect(said).toContain("usage-1: UNFINISHED (time-budget). 6 of its 10 edits have an answer")
      expect(said).toContain("4 wait for a later night")
    })
  )

  it.effect(
    "counts no answer for an edit two runs disagreed on, in a run Fallow finished",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = reportOf({ status: "complete", changed: { survived: 1, flaky: 1 } })
      const { passed, said } = yield* mutated({ report: O.some(report), code: 0 })
      assertTrue(passed)
      expect(said).toContain("usage-1: complete. 9 of its 10 edits have an answer")
      expect(said).toContain("1 undecided, since two runs disagreed")
    })
  )

  it.effect(
    "fails, and calls nothing complete, on an error, on no report, and on a file fallow did not find",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const complete = reportOf({ status: "complete" })
      const unmatched = reportOf({ status: "partial", unmatched: ["src/Gone.ts"] })
      const broken = yield* mutated({ report: O.some(complete), code: 2 })
      const silent = yield* mutated({ report: O.none(), code: 0 })
      const gone = yield* mutated({ report: O.some(unmatched), code: 0 })
      expect([broken.passed, silent.passed, gone.passed]).toEqual([false, false, false])
      expect(broken.said).toContain("usage-1: UNFINISHED. Fallow ended with exit code 2")
      expect(broken.said).toContain("it broke")
      expect(silent.said).toContain("usage-1: UNFINISHED. Fallow ended with exit code 0")
      expect(gone.said).toContain("Fallow found no source file for src/Gone.ts")
      expect(A.filter([broken.said, silent.said, gone.said], Str.includes("complete."))).toEqual([])
    })
  )

  it.effect(
    "stops a command that outlives its time, and fails when it left no report",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { passed, said } = yield* stopped(O.none())
      expect(passed).toBe(false)
      expect(said).toContain("usage-1: UNFINISHED. The command was stopped after 195 s")
    })
  )

  it.effect(
    "keeps what a stopped command had answered, and says the group is unfinished",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = reportOf({ status: "partial", reasons: ["interrupted"], changed: { killed: 1, pending: 4 } })
      const { passed, said } = yield* stopped(O.some(report))
      expect(passed).toBe(true)
      expect(said).toContain("usage-1: UNFINISHED (interrupted). 6 of its 10 edits have an answer")
    })
  )
})
