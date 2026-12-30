/**
 * Reads turbo's record and logs after a run. A failed task always has something to read, even with an unfamiliar log.
 *
 * @packageDocumentation
 */

import * as Util from "node:util"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Entry } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { CheckFinding, FixLine, TurboLogLine, TurboRun } from "./CheckSummary.schema.ts"

/**
 * How the file ends that `ci work` leaves beside turbo's records for a check that failed and left none: it is uploaded
 * with them, and says that the job's kept times do not tell all that failed.
 *
 * @category constants
 */
export const NO_RECORD_ENDING = ".no-record.json"

/**
 * The newest turbo run names sort in creation order; only JSON run records count.
 *
 * @category programs
 */
export const checkRuns = Effect.fn("Check.runs")(function* (): Effect.fn.Return<ReadonlyArray<Entry>, RepoError, Repo> {
  const repo = yield* Repo
  const entries = yield* repo.entries(repo.join(repo.root, ".turbo/runs"))
  return A.sort(
    A.filter(
      entries,
      (entry) => !entry.directory && Str.endsWith(".json")(entry.name) && !Str.endsWith(NO_RECORD_ENDING)(entry.name)
    ),
    (a: Entry, b: Entry) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0)
  )
})

// Logs may include both ANSI colour and turbo's package prefix. Retain the whole diagnostic sentence.
/** A line number as a log writes it, when an integer holds it: `Number` alone would pass 9007199254740993 on. */
const LogLineNumber = S.FiniteFromString.pipe(
  S.decodeTo(S.Int),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

const clean = (text: string) =>
  Str.trim(Str.replace(/^[@\w/-]+:[a-z][\w:-]*: /i, "")(Util.stripVTControlCharacters(text)))
// The runner's echo of the command (`$ bun ...`) and its closing `error: script "x" exited` say nothing to fix.
const noise = (text: string) => /^\$ |^error: script "/.test(text)
// A runner's own verdict on what failed: Vitest's `FAIL` and `×`, an assertion, a TypeScript error, a falsified
// property. These lead, so a slow suite's logged warnings, printed first, never push the failure out of the ten.
const verdict = (text: string) =>
  /^(?:FAIL\b|×|✗|✘)|\bAssertionError\b|\berror TS\d+|\bProperty falsified\b|^Error: /.test(text)
// A logger's warning, Vitest's `stdout |` and `stderr |` headings and a passing test's `✓` name a file and line but
// report no failure.
const quiet = (text: string) => /\bWARN\b|\bwarn(?:ing)?:|^(?:stdout|stderr) \| |^[✓√]/i.test(text)
const says = (text: string) =>
  /error|FAIL|AssertionError|❯|\bholds\b|\bWrite:|\bPut\b|\bUse\b|\bexpected\b|\brefus|\bhelp:|\bhint:|\bConsider\b|\bFormat issues\b|\bRun without\b/i.test(
    text
  ) ||
  /\.(?:tsx?|jsx?|mjs|cjs|py|jsonc?|mdx?|css|s[ac]ss|ya?ml|toml|sql|sh|html|graphql|ttl)(?::\d+|\(\d+|\s|$)/.test(text)

/**
 * What a log line is: noise, a runner's verdict, a diagnostic, a diagnostic that only names a place (a warning, a
 * passing test), or anything else. A verdict leads, a quiet diagnostic comes last.
 */
const LineKind = LiteralKit(["Noise", "Verdict", "Diagnostic", "Quiet", "Other"])
type LineKind = typeof LineKind.Type

/** The kind of a cleaned log line. */
const kindOf = (text: string): LineKind =>
  noise(text) ? "Noise" : verdict(text) ? "Verdict" : says(text) ? (quiet(text) ? "Quiet" : "Diagnostic") : "Other"

/** Whether a line is one a person fixes from. */
const diagnostic = (text: string): boolean =>
  LineKind.match(kindOf(text), {
    Noise: () => false,
    Verdict: () => true,
    Diagnostic: () => true,
    Quiet: () => true,
    Other: () => false
  })

/** A verdict first, a quiet diagnostic last. */
const rank = Order.mapInput(Num.Order, (text: string): number =>
  LineKind.match(kindOf(text), {
    Noise: () => 1,
    Verdict: () => 0,
    Diagnostic: () => 1,
    Quiet: () => 2,
    Other: () => 1
  })
)

/**
 * Reads the newest record, or an explicitly selected fresh record, and gathers failures without reading passing logs.
 *
 * @category programs
 */
export const checkSummary = Effect.fn("Check.summary")(function* (
  run?: string
): Effect.fn.Return<ReadonlyArray<CheckFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const runs = yield* checkRuns()
  const selected = run === undefined ? O.map(A.head(runs), (entry) => entry.path) : O.some(run)
  if (O.isNone(selected)) return [CheckFinding.cases.NoRun.make({ runs: ".turbo/runs" })]
  const record = yield* repo.json(TurboRun)(selected.value)
  const companion = Str.replace(/\.json$/, ".log")(selected.value)
  const structured = yield* repo
    .exists(companion)
    .pipe(Effect.flatMap((exists) => (exists ? repo.json(S.Array(TurboLogLine))(companion) : Effect.succeed([]))))
  const failures = yield* Effect.forEach(
    record.tasks,
    Effect.fnUntraced(function* (task): Effect.fn.Return<ReadonlyArray<CheckFinding>> {
      // A task turbo could not start has no exit code: it failed, and turbo's error says why.
      if (O.isNone(task.execution) || O.contains(task.execution.value.exitCode, 0)) return A.empty<CheckFinding>()
      // What this run printed for the task comes first. A task turbo never caches keeps a log file from an earlier
      // run, or none, so its file is read only when the run's own log holds nothing for it.
      const printed = A.map(
        A.filter(structured, (line) => line.source === task.taskId),
        (line) => line.text
      )
      const fromFile = A.isReadonlyArrayEmpty(printed) ? task.logFile : O.none()
      const log = O.getOrElse(fromFile, () => repo.relative(companion, repo.root))
      const text = yield* O.match(fromFile, {
        onNone: () => Effect.succeed(A.join(printed, "\n")),
        onSome: () => repo.text(repo.join(repo.root, log)).pipe(Effect.orElseSucceed(() => "Log could not be read"))
      })
      const all = A.filter(A.map(Str.split(/\r?\n/)(text), clean), (line) => Str.isNonEmpty(line) && !noise(line))
      // Vitest prints a failure twice (where it happened and again at the end), so a line is kept once. Sorting is
      // stable: within a rank, the log's order stands.
      const matches = A.sort(A.dedupe(A.filter(all, diagnostic)), rank)
      const selectedLines = A.isReadonlyArrayEmpty(matches) ? A.takeRight(all, 8) : A.take(matches, 10)
      const lines = A.map(A.isReadonlyArrayEmpty(selectedLines) ? ["Log is empty"] : selectedLines, (text) => {
        const location =
          /(?:^|\s)([^\s():]+\.(?:tsx?|jsx?|mjs|cjs|py|jsonc?|mdx?|css|s[ac]ss|ya?ml|toml|sql|sh|html|graphql|ttl))(?:\((\d+),\d+\)|:(\d+)(?::\d+)?|(?=\s|$))/.exec(
            text
          )
        const file = O.flatMap(O.fromNullishOr(location), (match) => O.fromUndefinedOr(match[1]))
        const line = O.flatMap(O.fromNullishOr(location), (match) =>
          O.orElse(O.fromUndefinedOr(match[2]), () => O.fromUndefinedOr(match[3]))
        )
        return FixLine.make({
          file: O.map(file, (file) =>
            repo.normalize(
              Str.startsWith("/")(file)
                ? repo.relative(file, repo.root)
                : Str.isEmpty(task.directory) ||
                    Str.startsWith(`${task.directory}/`)(file) ||
                    Str.startsWith("packages/")(file) ||
                    Str.startsWith("apps/")(file)
                  ? file
                  : repo.join(task.directory, file)
            )
          ),
          // A run of digits past a safe integer is no line any editor opens: the diagnostic keeps its file and text.
          line: O.flatMap(line, LogLineNumber.decodeUnknownOption),
          text
        })
      })
      return [
        CheckFinding.cases.TaskFailed.make({
          task: task.taskId,
          exitCode: task.execution.value.exitCode,
          error: task.execution.value.error,
          log,
          lines,
          shown: matches.length
        })
      ]
    }),
    { concurrency: 1 }
  )
  return A.append(
    A.flatten(failures),
    CheckFinding.cases.Counted.make({ attempted: record.execution.attempted, failed: record.execution.failed })
  )
})

// Keep the original compiler diagnostic alongside the edit for a recognized failure.
const compilerMessage = ({ file, text }: FixLine): string => {
  if (Str.endsWith("error TS2304: Cannot find name 'O'.")(text)) {
    return text + ' If O is Effect Option, add import * as O from "effect/Option".'
  }
  if (O.contains(file, "packages/catalog/host/test/support/catalogTables.ts")) {
    return Str.replace(
      /(error TS2741: Property '([^']+)' is missing in type .*)$/,
      "$1 Add $2 to this table's entry in catalogFixtures. Write $2: null for an absent nullable field, or use its expected stored value."
    )(text)
  }
  return text
}

/**
 * Prints the final block with each task's diagnostic lines and the log holding the rest.
 *
 * @category formatting
 */
export const checkSentence = CheckFinding.match({
  NoRun: ({ runs }) => err(`No turbo run summary in ${runs}; run turbo with --summarize`),
  TaskFailed: ({ task, exitCode, error, log, lines, shown }) =>
    err(
      A.join(
        [
          `${task} (${O.match(exitCode, {
            onNone: () =>
              O.match(error, { onNone: () => "no exit code", onSome: (said) => `it did not start: ${said}` }),
            onSome: (code) => `exit ${code}`
          })})`,
          ...A.map(
            lines,
            (line) =>
              `  ${O.match(line.file, {
                onNone: () => "",
                onSome: (file) =>
                  Str.startsWith(file)(line.text)
                    ? ""
                    : `${file}${O.match(line.line, { onNone: () => "", onSome: (n) => `:${n}` })}  `
              })}${compilerMessage(line)}`
          ),
          ...(shown > lines.length ? [`  and ${shown - lines.length} more in ${log}`] : []),
          `  log: ${log}`
        ],
        "\n"
      )
    ),
  Counted: ({ attempted, failed }) => (failed > 0 ? err : out)(`${failed} of ${attempted} tasks failed`)
})
