import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { Repo } from "../src/Repo.service.ts"
import { checkRun } from "../src/commands/Check/Check.command.ts"
import {
  CheckFinding,
  CheckRunFailed,
  TurboExecution,
  TurboLogLine,
  TurboRun,
  TurboRunExecution,
  TurboTask
} from "../src/commands/Check/CheckSummary.schema.ts"
import { checkSentence, checkSummary } from "../src/commands/Check/CheckSummary.task.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { inTree, json } from "./support/tree.ts"

type TaskOptions = { readonly directory?: string; readonly logFile?: string }

const task: {
  (exitCode: number, options: TaskOptions): (taskId: string) => TurboTask
  (taskId: string, exitCode: number, options: TaskOptions): TurboTask
} = dual(
  3,
  (taskId: string, exitCode: number, { directory = "", logFile = `.turbo/${taskId}.log` }: TaskOptions): TurboTask =>
    TurboTask.make({
      taskId,
      directory,
      logFile: O.some(logFile),
      execution: TurboExecution.makeOption({ exitCode: O.some(exitCode), error: O.none() })
    })
)
const companion = (lines: ReadonlyArray<TurboLogLine>) =>
  S.encodeResult(TurboLogLine.pipe(S.Array, S.fromJsonString))(lines).pipe(Result.getOrThrow)

const runJson = S.fromJsonString(TurboRun)
const record: {
  (failed: number, attempted: number): (tasks: ReadonlyArray<TurboTask>) => string
  (tasks: ReadonlyArray<TurboTask>, failed: number, attempted: number): string
} = dual(3, (tasks: ReadonlyArray<TurboTask>, failed: number, attempted: number): string =>
  S.encodeResult(runJson)(
    TurboRun.make({
      execution: TurboRunExecution.make({ exitCode: failed > 0 ? 1 : 0, attempted, failed, command: O.none() }),
      tasks
    })
  ).pipe(Result.getOrThrow)
)

describe("check summary", () => {
  it.effect("names a task turbo could not start, which it records with no exit code, and reads the record", () =>
    inTree(
      {
        // As turbo writes it when a task's command is not found: `"exitCode": null` and its error beside.
        ".turbo/runs/001.json": json({
          execution: { command: "turbo run check", exitCode: 1, attempted: 2, failed: 1, cached: 0, success: 1 },
          tasks: [
            {
              taskId: "//#dual:check",
              directory: "",
              execution: {
                startTime: 1796124426651,
                endTime: 1796124426651,
                error: "No such file or directory (os error 2)",
                exitCode: null
              }
            },
            { taskId: "@x/pass#test", directory: "packages/pass", execution: { exitCode: 0 } }
          ]
        })
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failures = A.filter(findings, CheckFinding.guards.TaskFailed)
        expect(A.map(failures, (failure) => A.head(Str.split("\n")(checkSentence(failure).text)))).toEqual([
          O.some("//#dual:check (it did not start: No such file or directory (os error 2))")
        ])
      })
    )
  )

  it.effect(
    "keeps both laws' refusals, locates tsrs and oxlint errors, and ignores passing and never-started logs",
    () =>
      inTree(
        {
          ".turbo/runs/001.json": record(
            [
              task("//#defaults:check", 1, {}),
              task("//#assertions:check", 1, {}),
              task("@x/model#check", 2, {
                directory: "packages/model",
                logFile: "packages/model/.turbo/turbo-check.log"
              }),
              TurboTask.make({
                taskId: "@x/pass#test",
                directory: "packages/pass",
                logFile: O.none(),
                execution: TurboExecution.makeOption({ exitCode: O.some(0), error: O.none() })
              }),
              TurboTask.make({
                taskId: "@x/blocked#check",
                directory: "packages/blocked",
                logFile: O.none(),
                execution: O.none()
              })
            ],
            3,
            4
          ),
          ".turbo///#defaults:check.log":
            "root:defaults:check: packages/catalog/domain/src/Words.rules.ts  holds 1 fallback, and may hold 0: Put the starting value on the schema",
          ".turbo///#assertions:check.log":
            "\u001b[31mpackages/catalog/domain/src/Words.rules.ts:20:67: error: Forbidden non-null assertion. Use Option instead\u001b[0m",
          "packages/model/.turbo/turbo-check.log": A.join(
            [
              "src/Words.rules.ts(17,14): error TS2322: Type string is not assignable to number",
              "src/Reads.test.ts(5,9): error TS2304: Cannot find name 'O'.",
              "src/Other.ts(2,1): error TS2304: Cannot find name 'total'."
            ],
            "\n"
          )
        },
        Effect.gen(function* () {
          const findings = yield* checkSummary()
          const failures = A.filter(findings, CheckFinding.guards.TaskFailed)
          expect(failures).toHaveLength(3)
          const defaults = O.getOrUndefined(A.findFirst(failures, (finding) => finding.task === "//#defaults:check"))
          assertDefined(defaults)
          expect(A.head(defaults.lines).pipe(O.flatMap((line) => line.file))).toEqual(
            O.some("packages/catalog/domain/src/Words.rules.ts")
          )
          const typed = O.getOrUndefined(A.findFirst(failures, (finding) => finding.task === "@x/model#check"))
          assertDefined(typed)
          const line = O.getOrUndefined(A.head(typed.lines))
          assertDefined(line)
          assertSome(line.file, "packages/model/src/Words.rules.ts")
          assertSome(line.line, 17)
          const summary = Str.split("\n")(checkSentence(typed).text)
          expect(summary).toContain(
            `  packages/model/src/Reads.test.ts:5  src/Reads.test.ts(5,9): error TS2304: Cannot find name 'O'. If O is Effect Option, add import * as O from "effect/Option".`
          )
          expect(summary).toContain(
            "  packages/model/src/Other.ts:2  src/Other.ts(2,1): error TS2304: Cannot find name 'total'."
          )
          expect(
            A.join(
              A.map(findings, (finding) => checkSentence(finding).text),
              "\n"
            )
          ).toContain("Put the starting value on the schema")
          expect(
            A.last(findings).pipe(
              O.map(checkSentence),
              O.map((line) => line.text)
            )
          ).toEqual(O.some("3 of 4 tasks failed"))
        })
      )
  )

  it.effect("names the missing catalog fixture property and keeps unrelated compiler errors intact", () => {
    const missing =
      "error TS2741: Property 'oneField' is missing in type '{}' but required in type '{ oneField: string | null; }'."
    return inTree(
      {
        ".turbo/runs/001.json": record([task("catalog#check", 1, { directory: "packages/catalog/host" })], 1, 1),
        ".turbo/catalog#check.log": A.join(
          [`test/support/catalogTables.ts(158,3): ${missing}`, `src/Other.ts(7,1): ${missing}`],
          "\n"
        )
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        const lines = Str.split("\n")(checkSentence(failure).text)
        expect(lines).toContain(
          `  packages/catalog/host/test/support/catalogTables.ts:158  test/support/catalogTables.ts(158,3): ${missing} Add oneField to this table's entry in catalogFixtures. Write oneField: null for an absent nullable field, or use its expected stored value.`
        )
        expect(lines).toContain(`  packages/catalog/host/src/Other.ts:7  src/Other.ts(7,1): ${missing}`)
      })
    )
  })

  it.effect("caps matched lines at ten and links the overflow, while unfamiliar logs use their last eight lines", () =>
    inTree(
      {
        ".turbo/runs/002.json": record([task("many", 1, {}), task("odd", 1, {})], 2, 2),
        ".turbo/many.log": A.join(
          A.makeBy(13, (n) => `error ${n}`),
          "\n"
        ),
        ".turbo/odd.log": A.join(
          A.makeBy(12, (n) => `unfamiliar ${n}\n`),
          "\n"
        )
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failures = A.filter(findings, CheckFinding.guards.TaskFailed)
        const many = O.getOrUndefined(A.head(failures))
        assertDefined(many)
        expect(many.lines).toHaveLength(10)
        expect(many.shown).toBe(13)
        expect(checkSentence(many).text).toContain("and 3 more in .turbo/many.log")
        const odd = O.getOrUndefined(A.last(failures))
        assertDefined(odd)
        expect(A.map(odd.lines, (line) => line.text)).toEqual(A.makeBy(8, (n) => `unfamiliar ${n + 4}`))
      })
    )
  )

  it.effect("keeps Vitest failure headings and error locations", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([task("test", 1, { directory: "packages/model" })], 1, 1),
        ".turbo/test.log":
          "FAIL test/Words.test.ts > words\nAssertionError: expected true to be false\n ❯ test/Words.test.ts:8:2"
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failures = A.filter(findings, CheckFinding.guards.TaskFailed)
        const failure = O.getOrUndefined(A.head(failures))
        assertDefined(failure)
        expect(failure.lines).toHaveLength(3)
        const location = O.getOrUndefined(A.last(failure.lines))
        assertDefined(location)
        assertSome(location.file, "packages/model/test/Words.test.ts")
      })
    )
  )

  it.effect("keeps a diagnostic whose line number no integer holds, with its file and without the line", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([task("lint", 1, { directory: "packages/model" })], 1, 1),
        ".turbo/lint.log": "src/Words.ts:9007199254740993:2  error  a rule broke"
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.head(A.filter(findings, CheckFinding.guards.TaskFailed)))
        assertDefined(failure)
        const location = O.getOrUndefined(A.head(failure.lines))
        assertDefined(location)
        assertSome(location.file, "packages/model/src/Words.ts")
        assertNone(location.line)
        expect(location.text).toBe("src/Words.ts:9007199254740993:2  error  a rule broke")
      })
    )
  )

  it.effect("puts the failing test before logged warnings, and a failure printed twice once", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([task("test:slow", 1, { directory: "apps/inventory" })], 1, 1),
        ".turbo/test:slow.log": A.join(
          [
            ...A.flatMap(
              A.makeBy(6, (n) => n),
              (n) => [
                `stderr | test/server/Auth.slow.test.ts:${n + 10} > sign-in > case ${n}`,
                `2026-11-27T05:14:44.520Z WARN [Better Auth]: Base URL is not set. Set the baseURL option, or use a dynamic baseURL (${n})`
              ]
            ),
            " ✓  slow  test/server/QueryPlans.slow.test.ts (1 test) 1065ms",
            " × a replace keeps a copy 22662ms",
            " FAIL  slow  test/server/ItemChecks.slow.test.ts:90 > a replace keeps a copy",
            "Error: Property falsified after 38 run(s) and 0 shrink(s)",
            "Failure: AssertionError: expected false to be true",
            " ❯ test/server/ItemChecks.slow.test.ts:103:42",
            " FAIL  slow  test/server/ItemChecks.slow.test.ts:90 > a replace keeps a copy",
            "Error: Property falsified after 38 run(s) and 0 shrink(s)"
          ],
          "\n"
        )
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        expect(A.map(A.take(failure.lines, 5), (line) => line.text)).toEqual([
          "× a replace keeps a copy 22662ms",
          "FAIL  slow  test/server/ItemChecks.slow.test.ts:90 > a replace keeps a copy",
          "Error: Property falsified after 38 run(s) and 0 shrink(s)",
          "Failure: AssertionError: expected false to be true",
          "❯ test/server/ItemChecks.slow.test.ts:103:42"
        ])
        expect(failure.shown).toBe(18)
        expect(A.every(A.drop(failure.lines, 5), (line) => /stderr \||WARN|✓/.test(line.text))).toBe(true)
      })
    )
  )

  it.effect("reports NoRun when no record exists", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        expect(A.every(findings, CheckFinding.guards.NoRun)).toBe(true)
      })
    )
  )

  it.effect("reads the newest record and handles a failed task with no saved log", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([], 0, 10),
        ".turbo/runs/002.json": record(
          [
            TurboTask.make({
              taskId: "//#missing",
              directory: "",
              logFile: O.none(),
              execution: TurboExecution.makeOption({ exitCode: O.some(1), error: O.none() })
            })
          ],
          1,
          1
        )
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        expect(checkSentence(failure).text).toContain("Log is empty")
        expect(
          A.last(findings).pipe(
            O.map(checkSentence),
            O.map((line) => line.text)
          )
        ).toEqual(O.some("1 of 1 tasks failed"))
      })
    )
  )
  it.effect("prints a passing standalone summary on stdout", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([], 0, 12)
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        expect(A.map(findings, checkSentence)).toEqual([{ to: "Out", text: "0 of 12 tasks failed" }])
      })
    )
  )

  it.effect("preserves a child's nonzero exit code when it writes no turbo record", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const result = yield* checkRun(["sh", "-c", "exit 7"]).pipe(Effect.result)
        assertFailure(result, CheckRunFailed.make({ code: 7 }))
      })
    )
  )

  it.effect("preserves repeated arguments and adds each runner flag once", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* checkRun([
          "sh",
          "-c",
          'printf "%s\\n" "$@" > received.txt',
          "runner",
          "same",
          "same",
          "--continue",
          "--summarize",
          "--continue"
        ])
        const repo = yield* Repo
        const received = yield* repo.text(repo.join(repo.root, "received.txt"))
        expect(received).toMatch(
          /^same\nsame\n--continue\n--summarize\n--log-file=\.turbo\/check-output\.[0-9a-z]+\.json\n$/
        )
      })
    )
  )
  it.effect.each([
    { flag: ["--log-file=custom.json"], selected: "custom.json", said: "explicit equals" },
    { flag: ["--log-file", "custom.json"], selected: "custom.json", said: "explicit separate" },
    { flag: ["--log-file"], selected: ".turbo/logs/002.json", said: "automatic log" }
  ])("collects the $said in the fresh run companion", ({ flag, selected, said }) =>
    inTree(
      { ".turbo/logs/001.json": "older automatic log", ".turbo/check-output.json": "default log" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const run = record([], 0, 1)
        yield* checkRun([
          "sh",
          "-c",
          'mkdir -p .turbo/runs; printf "%s" "$1" > .turbo/runs/002.json; printf "%s" "$2" > "$3"; shift 3; printf "%s\\n" "$@" > received.txt',
          "runner",
          run,
          said,
          selected,
          ...flag
        ])
        const received = yield* repo.text(repo.join(repo.root, "received.txt"))
        expect(received).toBe(A.join([...flag, "--continue", "--summarize", ""], "\n"))
        const companion = yield* repo.text(repo.join(repo.root, ".turbo/runs/002.log"))
        expect(companion).toBe(said)
      })
    )
  )

  it.effect("retains the newest ten JSON run records and leaves other files alone", () =>
    inTree(
      {
        ...R.fromEntries(A.makeBy(12, (n) => [`.turbo/runs/${n + 100}.json`, "{}"])),
        ".turbo/runs/keep.txt": "keep"
      },
      Effect.gen(function* () {
        yield* checkRun(["sh", "-c", "exit 0"])
        const repo = yield* Repo
        const entries = yield* repo.entries(repo.join(repo.root, ".turbo/runs"))
        expect(
          pipe(
            entries,
            A.map((entry) => entry.name),
            A.sort(Str.Order)
          )
        ).toEqual([
          "102.json",
          "103.json",
          "104.json",
          "105.json",
          "106.json",
          "107.json",
          "108.json",
          "109.json",
          "110.json",
          "111.json",
          "keep.txt"
        ])
      })
    )
  )
  it.effect("retains document and configuration refusals with their named paths", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([task("docs", 1, {})], 1, 1),
        ".turbo/docs.log":
          "docs/guide.md  missing description; add the frontmatter field\n.github/workflows/ci.yml:12:3: invalid mapping"
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        expect(A.map(failure.lines, (line) => line.file)).toEqual([
          O.some("docs/guide.md"),
          O.some(".github/workflows/ci.yml")
        ])
      })
    )
  )
  it.effect("reads what this run printed, not the log file an earlier run of an uncached task left", () =>
    inTree(
      {
        ".turbo/runs/001.json": record(
          [task("//#format:check", 1, { directory: "", logFile: ".turbo/turbo-format.log" })],
          1,
          1
        ),
        ".turbo/turbo-format.log": "All matched files use the correct format.",
        ".turbo/runs/001.log": companion([
          TurboLogLine.make({ source: "//#format:check", text: "packages/x/src/New.ts (2ms)" }),
          TurboLogLine.make({
            source: "//#format:check",
            text: "Format issues found in above 1 files. Run without `--check` to fix."
          })
        ])
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        const said = checkSentence(failure).text
        expect(said).toContain("  packages/x/src/New.ts (2ms)")
        expect(said).not.toContain("packages/x/src/New.ts  packages/x/src/New.ts")
        expect(said).not.toContain("correct format")
        expect(failure.log).toBe(".turbo/runs/001.log")
      })
    )
  )
  it.effect("reads uncached law output from the structured companion when turbo saved no task log", () =>
    inTree(
      {
        ".turbo/runs/001.json": record(
          [
            TurboTask.make({
              taskId: "//#defaults:check",
              directory: "",
              logFile: O.none(),
              execution: TurboExecution.makeOption({ exitCode: O.some(1), error: O.none() })
            })
          ],
          1,
          1
        ),
        ".turbo/runs/001.log": companion([
          TurboLogLine.make({ source: "turbo", text: "runner info" }),
          TurboLogLine.make({
            source: "//#defaults:check",
            text: "packages/catalog/domain/src/Words.rules.ts  holds a fallback: Put the starting value on the schema"
          }),
          TurboLogLine.make({
            source: "//#defaults:check",
            text: "packages/catalog/domain/src/Words.rules.ts:16  xs[0]!"
          })
        ])
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        expect(failure.lines).toHaveLength(2)
        expect(checkSentence(failure).text).toContain("Put the starting value on the schema")
        expect(failure.log).toBe(".turbo/runs/001.log")
      })
    )
  )
  it.prop("structured task output generates only valid values", [Arbitrary.schema(TurboLogLine)], ([line]) => {
    expect(S.is(TurboLogLine)(line)).toBe(true)
  })
  it.effect("retains a formatter's bare file path and its repair instruction", () =>
    inTree(
      {
        ".turbo/runs/001.json": record([task("format", 1, {})], 1, 1),
        ".turbo/format.log":
          'packages/catalog/domain/src/Words.rules.ts (0ms)\nFormat issues found in above 1 files. Run without `--check` to fix.\nerror: script "format:check" exited with code 1'
      },
      Effect.gen(function* () {
        const findings = yield* checkSummary()
        const failure = O.getOrUndefined(A.findFirst(findings, CheckFinding.guards.TaskFailed))
        assertDefined(failure)
        expect(A.head(failure.lines).pipe(O.flatMap((line) => line.file))).toEqual(
          O.some("packages/catalog/domain/src/Words.rules.ts")
        )
        expect(checkSentence(failure).text).toContain("Run without `--check` to fix")
      })
    )
  )
})

layer(TestConsole.layer)("failing checks report their own run", (it) => {
  const oldRun = {
    ".turbo/runs/001.json": record([task("//#older", 1, { directory: "", logFile: ".turbo/older.log" })], 1, 1),
    ".turbo/older.log": "Error: older diagnostic\n"
  }
  it.effect("prints the fresh failing task and preserves the child exit code", () =>
    inTree(
      oldRun,
      Effect.gen(function* () {
        const result = yield* Effect.result(
          checkRun([
            "sh",
            "-c",
            'printf "%s" "$1" > .turbo/runs/002.json; printf "%s\n" "Error: fresh diagnostic" > .turbo/fresh.log; exit 7',
            "runner",
            record([task("//#fresh", 7, { directory: "", logFile: ".turbo/fresh.log" })], 1, 1)
          ])
        )
        assertFailure(result, CheckRunFailed.make({ code: 7 }))
        const lines = yield* TestConsole.errorLines
        const errors = A.join(A.map(lines, String), "\n")
        expect(errors).toContain("Error: fresh diagnostic")
        expect(errors).not.toContain("Error: older diagnostic")
      })
    )
  )
  // The run's own log is the argument after `--summarize`; the script writes turbo's structured lines there, as turbo
  // would, and the given number of new run records.
  const writesLogAndRecords = (records: number) =>
    `log="\${4#--log-file=}"; printf "%s" "$1" > "$log"; for n in $(seq 1 ${records}); do printf "%s" "$0" > .turbo/runs/00$((n + 1)).json; done; exit 7`
  const fresh = record(
    [
      TurboTask.make({
        taskId: "//#fresh",
        directory: "",
        logFile: O.none(),
        execution: TurboExecution.makeOption({ exitCode: O.some(7), error: O.none() })
      })
    ],
    1,
    1
  )
  const ownLines = companion([TurboLogLine.make({ source: "//#fresh", text: "Error: own diagnostic" })])

  it.effect("takes the one new record as this run's, saves its own log beside it and removes the log", () =>
    inTree(
      oldRun,
      Effect.gen(function* () {
        const repo = yield* Repo
        const mark = yield* consoleMark
        const result = yield* Effect.result(checkRun(["sh", "-c", writesLogAndRecords(1), fresh, ownLines]))
        assertFailure(result, CheckRunFailed.make({ code: 7 }))
        const [, errors] = yield* linesSince(mark)
        const said = A.join(A.map(errors, String), "\n")
        expect(said).toContain("//#fresh")
        expect(said).toContain("Error: own diagnostic")
        expect(said).not.toContain("Another check ran")
        const saved = yield* repo.text(repo.join(repo.root, ".turbo/runs/002.log"))
        expect(saved).toBe(ownLines)
        const turboFiles = yield* repo.entries(repo.join(repo.root, ".turbo"))
        const leftLogs = A.filter(turboFiles, (entry) => Str.startsWith("check-output.")(entry.name))
        expect(leftLogs).toEqual([])
      })
    )
  )

  it.effect("takes neither of two new records as this run's, says another check ran, and keeps its own log", () =>
    inTree(
      oldRun,
      Effect.gen(function* () {
        const repo = yield* Repo
        const mark = yield* consoleMark
        const result = yield* Effect.result(checkRun(["sh", "-c", writesLogAndRecords(2), fresh, ownLines]))
        assertFailure(result, CheckRunFailed.make({ code: 7 }))
        const [logs, errors] = yield* linesSince(mark)
        expect(logs).toEqual([])
        expect(A.map(errors, String)).toEqual([
          "\nCheck failures",
          expect.stringMatching(
            /^Another check ran in this worktree at the same time: 2 new run records appeared, and none can be told to be this run's, so no failure summary is printed\. This run's log is \.turbo\/check-output\.[0-9a-z]+\.json\.$/
          )
        ])
        const turboFiles = yield* repo.entries(repo.join(repo.root, ".turbo"))
        const kept = A.filter(turboFiles, (entry) => Str.startsWith("check-output.")(entry.name))
        expect(kept).toHaveLength(1)
      })
    )
  )

  it.effect("reports the missing fresh record instead of attributing an old failure", () =>
    inTree(
      oldRun,
      Effect.gen(function* () {
        const mark = yield* consoleMark
        const result = yield* Effect.result(checkRun(["sh", "-c", "exit 7"]))
        assertFailure(result, CheckRunFailed.make({ code: 7 }))
        // What the person reads when `bun run check` fails, on standard error only: the heading, then why there is
        // no summary to give, and nothing of the older run.
        const noRun = CheckFinding.cases.NoRun.make({ runs: ".turbo/runs (no new record from this run)" })
        const [logs, errors] = yield* linesSince(mark)
        expect([logs, errors]).toEqual([[], ["\nCheck failures", checkSentence(noRun).text]])
      })
    )
  )
})
