/**
 * `hook edit`, the one hook after an edit: it reads the edited file once, applies the safe fixes and the imports law's
 * repairs to a code file, formats the text with its checkout's oxfmt on standard input, writes it once, and then runs
 * the laws of `hook defaults`, `hook shapes` and `hook idioms` on the file as written, saying what those three say, in
 * that order. When the write held more than formatting, it tells the agent the file on disk differs. The caller
 * appends one line of counts per file to the record in the git common dir. The one thing not to break: it never refuses on its
 * own account and never fails, so it ends with exit 0 or the laws' exit 2, and it writes the file only while the file
 * still holds, byte for byte, the text it read.
 *
 * **Details**
 *
 * Claude Code starts every hook of one event at the same time. The four commands before this one (`laws format-hook`
 * and the three law hooks) therefore ran at once, the formatter writing the file while the laws read it, so a law
 * could judge the text before the formatter or after it. This hook fixes and formats first and judges what it wrote.
 * The fixing runs under its own bound of 5 s; the laws run under what is left of a 15 s deadline counted from the
 * read, inside the settings' 20 s timeout; the write is never cut short.
 *
 * A fix that stops, fixing that does not settle, text the fixes or the repairs leave unreadable, the bound passing and
 * any failure of the fixing leave the file formatted only, the reason counted in the record. A file a law's ledger
 * holds places for is left to the sweep that lowers that ledger, by that law's fix alone.
 *
 * A shared edit program judges linked worktrees with the edited checkout's repository services.
 * Other clones and local runs keep the checkout's own hook and its older fallback.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Clock from "effect/Clock"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { HookRefused, RepoError, Unencodable } from "../../Cli.errors.ts"
import type { ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { isolatedGit } from "../../internal/isolatedGit.ts"
import { PeakBytes, PressureHarness } from "../Check/Pressure.schema.ts"
import type { ProcMemory } from "../Check/ProcessTable.schema.ts"
import { procMemoryOf } from "../Check/ProcessTable.schema.ts"
import { TypeCheckAnswer } from "../Check/TypeCheck.schema.ts"
import { askTypes } from "../Check/TypeSocket.task.ts"
import type { FixOutcome, ImportRepair } from "../Fix/Fix.schema.ts"
import { FixEnd } from "../Fix/Fix.schema.ts"
import { ImportRepairs } from "../Fix/ImportRepairs.service.ts"
import { safeFixSpecs } from "../Fix/SafeFixes.data.ts"
import { SafeFixes } from "../Fix/SafeFixes.service.ts"
import { formatHook, formatted } from "../Laws/FormatHook.task.ts"
import type { AdviceCandidate } from "../Laws/SchemaOperations.check.ts"
import type { EditLedger } from "../Laws/internal/ledger.ts"
import { editLedger } from "../Laws/internal/ledger.ts"
import { readProgram } from "../Laws/internal/tryCode.ts"
import type { Edited, LawHookAnswer } from "./EditHook.task.ts"
import {
  answerWords,
  askItsCheckout,
  fromHere,
  idiomHints,
  lawHooksAnswerOn,
  relayHarness,
  saidAsOne,
  sayAdvice,
  sayOnStandardOutput,
  selectEdit
} from "./EditHook.task.ts"
import type { FixStageEnd } from "./EditOnce.schema.ts"
import {
  EditDone,
  EditEnding,
  EditOutcome,
  EditRecord,
  EditTimes,
  LawFixed,
  LawRefused,
  editNotice,
  lawCountsOf
} from "./EditOnce.schema.ts"
import { cursorDeliveryOf, payloadsOf, replySeparator } from "./EditPayload.schema.ts"
import type { EditRecordsShape } from "./EditRecords.service.ts"
import { EditRecords } from "./EditRecords.service.ts"
import { editStageLaws } from "./EditStage.data.ts"
import { codeFile } from "./Hook.rules.ts"
import { EditWrite } from "./Hook.schema.ts"
import { refuse, within } from "./Hook.task.ts"
import { linkedCheckout } from "./LatestEdit.task.ts"

/** What the hook needs of the platform: files, paths, processes and a digest. */
type Platform = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest

/**
 * The safe fixes and the import repairs the hook runs, over the repository they read: the checkout's own in
 * `hook edit`, a test's stand-ins in a test.
 *
 * @category layers
 */
export type EditFixes = Layer.Layer<SafeFixes | ImportRepairs, RepoError, Repo>

/** This checkout's safe fixes, guarded by the laws' ledgers, and the imports law's repairs. */
const hereFixes: EditFixes = Layer.merge(SafeFixes.layer, ImportRepairs.layer)

/**
 * How long the laws may take once the file is written: past it the hook says nothing and exits 0, inside the 20 s
 * timeout the hook's entry in Claude Code's project settings gives it, past which Claude Code would kill it and show
 * the person an error.
 *
 * @category constants
 */
export const EDIT_HOOK_DEADLINE = Duration.seconds(15)

/**
 * How long the fixing may take: past it the file is formatted only. A third of {@link EDIT_HOOK_DEADLINE}, which leaves
 * the laws ten seconds when the fixing takes the whole bound.
 *
 * **Gotchas**
 *
 * The bound interrupts only where the fixing waits on I/O: building the fixes (the kit's hashes, the ledgers, the UI
 * packages' roots) and the imports law's reading of the checkout (git, the installed packages, the workspaces). It
 * cannot cut short the work that runs synchronously: a pass of `fixedPoint`, which parses and rewrites in one run, and
 * the Effect-import repair of the text. A slow pass runs to its end and the bound is noticed after it. No thread or
 * worker is added for it. The record's `ms.fix` is measured around the whole stage, after it returns, so a slow fix
 * shows there however long it ran.
 */
const FIX_STAGE_BOUND = Duration.seconds(5)

/**
 * Runs a stage of the hook under {@link EDIT_HOOK_DEADLINE}: its answer, or none once the deadline passes.
 *
 * @category combinators
 */
export const withinDeadline = <A, E, R>(stage: Effect.Effect<O.Option<A>, E, R>): Effect.Effect<O.Option<A>, E, R> =>
  stage.pipe(Effect.timeoutOption(EDIT_HOOK_DEADLINE), Effect.map(O.flatten))

/** The whole milliseconds from `started` (a clock reading) to now, never below 0. */
const msSince = (started: number): Effect.Effect<number> =>
  Effect.map(Clock.currentTimeMillis, (now) => Num.max(0, now - started))

/** A stage's answer and the whole milliseconds it took. */
const timed = <A, E, R>(stage: Effect.Effect<A, E, R>): Effect.Effect<readonly [A, number], E, R> =>
  Effect.flatMap(Clock.currentTimeMillis, (started) =>
    Effect.flatMap(stage, (answer) => Effect.map(msSince(started), (ms) => [answer, ms] as const))
  )

/** What is left of {@link EDIT_HOOK_DEADLINE} for a call that began at `started` (a clock reading). */
const timeLeft = (started: number): Effect.Effect<Duration.Duration> =>
  Effect.map(msSince(started), (spent) =>
    EDIT_HOOK_DEADLINE.pipe(Duration.subtract(Duration.millis(spent)), Duration.max(Duration.zero))
  )

/** The byte order mark a file may begin with; it is kept as the file had it, and oxfmt never sees it. */
const byteOrderMark = "﻿"

/** A file's bytes as text, byte for byte: a byte order mark stays in the text, and bytes that are not UTF-8 fail. */
const exactText = (input: { readonly file: string; readonly bytes: Uint8Array }): Effect.Effect<string, RepoError> =>
  Effect.try({
    try: () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(input.bytes),
    catch: () => RepoError.make({ path: input.file, message: `${input.file}: not UTF-8, left as it is` })
  })

/**
 * The text as the checkout's oxfmt formats it, given on standard input under the file's path from the checkout's
 * root (the checkout is its folder), so `.oxfmtrc.json`, its overrides and its ignores apply as they do to the file.
 * A byte order mark is taken off before and put back after. The text is kept as it is where the checkout has no
 * oxfmt, oxfmt refuses it (a syntax error) or oxfmt ignores the file (it prints the text back).
 */
const formattedText = Effect.fn("EditOnce.formattedText")(function* (input: {
  readonly root: string
  readonly file: string
  readonly source: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const oxfmt = repo.join(input.root, "node_modules", ".bin", "oxfmt")
  if (!(yield* repo.exists(oxfmt))) return input.source
  const mark = Str.startsWith(byteOrderMark)(input.source) ? byteOrderMark : ""
  const body = Str.replace(/^﻿/, "")(input.source)
  const answer = yield* repo.run(oxfmt, [`--stdin-filepath=${repo.relative(input.file, input.root)}`], {
    cwd: input.root,
    stdin: body
  })
  return answer.code === 0 && Str.isNonEmpty(answer.stdout) ? `${mark}${answer.stdout}` : input.source
})

/** What the fixing counted, kept whether its text is kept or not. */
interface FixCounts {
  readonly passes: number
  readonly deferred: number
  readonly failed: ReadonlyArray<string>
}

/** What the fixing made of the text read: the text to format, how it ended, and what that text carries. */
interface FixStage extends FixCounts {
  readonly text: string
  readonly end: FixStageEnd
  readonly fixed: ReadonlyArray<LawFixed>
  readonly repaired: ReadonlyArray<ImportRepair>
}

/** Nothing counted: the fixing did not run, or did not get as far as counting. */
const counted: FixCounts = { passes: 0, deferred: 0, failed: [] }

/** The text read, to be formatted only, with how the fixing ended and what it counted. */
const formattedOnly = (at: {
  readonly source: string
  readonly end: FixStageEnd
  readonly counts: FixCounts
}): FixStage => ({
  text: at.source,
  end: at.end,
  passes: at.counts.passes,
  deferred: at.counts.deferred,
  failed: at.counts.failed,
  fixed: [],
  repaired: []
})

/** A law as a record line and the notice name it: its check name without `:check`. */
const lawName = Str.replace(/:check$/, "")

/** What the safe fixes counted: their passes, the rewrites the last pass left, and the laws whose fix stopped. */
const countsOf = (outcome: FixOutcome): FixCounts => ({
  passes: outcome.passes,
  deferred: outcome.deferred.length,
  failed: pipe(
    A.map(outcome.failed, ({ law }) => lawName(law)),
    A.filter(Str.isNonEmpty),
    A.dedupe
  )
})

/** The places each law's fix rewrote over every pass, in the order the laws first wrote. */
const lawsFixed = (outcome: FixOutcome): ReadonlyArray<LawFixed> =>
  pipe(
    A.groupBy(outcome.applied, ({ rewrite }) => lawName(rewrite.law)),
    R.collect((law, places) => LawFixed.make({ law, places: places.length }))
  )

/**
 * How the safe fixes ended, as the stage counts it: a fix that stopped is `Erred`, whatever the pass made of the text
 * after it.
 */
const endOf = (outcome: FixOutcome): FixStageEnd =>
  A.isReadonlyArrayNonEmpty(outcome.failed)
    ? "Erred"
    : FixEnd.match(outcome.end, {
        Settled: (): FixStageEnd => "Settled",
        Unsettled: (): FixStageEnd => "Unsettled",
        Unreadable: (): FixStageEnd => "Unreadable",
        Broken: (): FixStageEnd => "Broken"
      })

/**
 * The safe fixes of the text read, then the imports law's repairs of their text. Any end of the fixes but settled
 * with no fix stopped keeps the text read, and so does repaired text that no longer parses.
 */
const fixedText = Effect.fn("EditOnce.fixedText")(function* (input: {
  readonly file: string
  readonly source: string
}): Effect.fn.Return<FixStage, RepoError, SafeFixes | ImportRepairs> {
  const fixes = yield* SafeFixes
  const outcome = yield* fixes.fixFile(input)
  const counts = countsOf(outcome)
  const end = endOf(outcome)
  if (end !== "Settled") return formattedOnly({ source: input.source, end, counts })
  const repairs = yield* ImportRepairs
  const repaired = yield* repairs.repairFile({ file: input.file, source: outcome.text })
  const reads =
    repaired.text === outcome.text || Result.isSuccess(readProgram({ file: input.file, source: repaired.text }))
  if (!reads) return formattedOnly({ source: input.source, end: "Broken", counts })
  return { ...counts, text: repaired.text, end, fixed: lawsFixed(outcome), repaired: repaired.repaired }
})

/**
 * The fixing of a code file, under {@link FIX_STAGE_BOUND}, on the fixes `input.fixes` builds; a file of another
 * ending is not fixed. The bound passing and any failure, the building of the fixes included, keep the text read; the
 * bound cannot interrupt a synchronous pass of the fixes (see {@link FIX_STAGE_BOUND}).
 */
const fixStage = (input: {
  readonly file: string
  readonly source: string
  readonly fixes: EditFixes
}): Effect.Effect<FixStage, never, Repo> =>
  O.isNone(Str.match(codeFile)(input.file))
    ? Effect.succeed(formattedOnly({ source: input.source, end: "NotRun", counts: counted }))
    : fixedText(input).pipe(
        within(input.fixes),
        Effect.timeoutOption(FIX_STAGE_BOUND),
        Effect.map(O.getOrElse(() => formattedOnly({ source: input.source, end: "OutOfTime", counts: counted }))),
        Effect.catchCause((cause) =>
          Effect.logDebug("The edit hook's fixing failed; the file is formatted only", cause).pipe(
            Effect.as(formattedOnly({ source: input.source, end: "Erred", counts: counted }))
          )
        )
      )

/** What the hook did to the file: what the fixing made of it, kept as written only when it was written. */
const doneOf = (at: {
  readonly fileBytes: PeakBytes
  readonly written: EditWrite
  readonly formatted: boolean
  readonly stage: FixStage
  readonly fixMs: number
  readonly formatMs: number
}): EditDone =>
  EditDone.make({
    fileBytes: at.fileBytes,
    written: at.written,
    formatted: at.formatted,
    fixEnd: at.stage.end,
    passes: at.stage.passes,
    fixed: EditWrite.is.Written(at.written) ? at.stage.fixed : [],
    repaired: EditWrite.is.Written(at.written) ? at.stage.repaired : [],
    deferred: at.stage.deferred,
    failed: at.stage.failed,
    fixMs: at.fixMs,
    formatMs: at.formatMs
  })

/**
 * Reads the file once, fixes a code file's text, formats it and writes it once, only when the text changed and the
 * file still holds, byte for byte, what was read. A file that is not UTF-8 is neither fixed, formatted nor written.
 *
 * @category programs
 */
export const writtenOnce = Effect.fn("EditOnce.writtenOnce")(function* (input: {
  readonly edited: Edited
  readonly fixes: EditFixes
}): Effect.fn.Return<EditDone, RepoError, Repo> {
  const repo = yield* Repo
  const { file, root } = input.edited
  const bytes = yield* repo.bytes(file)
  const fileBytes = ByteSize.bytes(bytes.byteLength)
  const read = yield* Effect.option(exactText({ file, bytes }))
  const untouched = formattedOnly({ source: "", end: "NotRun", counts: counted })
  if (O.isNone(read)) {
    return doneOf({ fileBytes, written: "Undecoded", formatted: false, stage: untouched, fixMs: 0, formatMs: 0 })
  }
  const [stage, fixMs] = yield* timed(fixStage({ file, source: read.value, fixes: input.fixes }))
  const [final, formatMs] = yield* timed(formattedText({ root, file, source: stage.text }))
  const formatted = final !== stage.text
  if (final === read.value) return doneOf({ fileBytes, written: "Kept", formatted, stage, fixMs, formatMs })
  const now = yield* repo.bytes(file)
  const still = yield* Effect.option(exactText({ file, bytes: now }))
  if (!O.contains(still, read.value))
    return doneOf({ fileBytes, written: "ChangedUnder", formatted, stage, fixMs, formatMs })
  yield* repo.writeBytes(file, new TextEncoder().encode(final))
  return doneOf({ fileBytes, written: "Written", formatted, stage, fixMs, formatMs })
})

/** Whether another checkout's `hook edit` answered: it passed (exit 0) or refused with words (exit 2). */
const answered = ({ code, stderr }: ToolAnswer): boolean => code === 0 || (code === 2 && Str.isNonEmpty(stderr))

/**
 * What another checkout's own `hook edit` said, as this hook says it. A refusal is its standard error, which already
 * carries that checkout's idioms hint after the refusals. A pass gets the idioms hint for a code file, rendered here
 * as `hook idioms` renders it for another checkout: that checkout's standard output is not passed on.
 */
const askedAnswer = Effect.fn("EditOnce.askedAnswer")(function* (input: {
  readonly edited: Edited
  readonly asked: ToolAnswer
}): Effect.fn.Return<O.Option<LawHookAnswer>, never, Repo | Platform> {
  if (input.asked.code === 2) return O.some({ refusal: O.some(input.asked.stderr), hint: "", refused: [] })
  if (O.isNone(Str.match(codeFile)(input.edited.file))) return O.none()
  const hint = yield* idiomHints(input.edited).pipe(Effect.orElseSucceed(() => ""))
  if (Str.isEmpty(hint)) return O.none()
  return O.some({ refusal: O.none(), hint, refused: [] })
})

// Only names known to this checkout can enter its record. An older or unreadable reply still
// carries its refusal on standard error, with delivery classified as unknown.
const knownLaws: ReadonlyArray<string> = [
  "document-edit",
  "python-edit",
  "types",
  ...editStageLaws,
  ...A.map(safeFixSpecs, (spec) => lawName(spec.check))
]
const knownLaw = (name: string) => A.contains(knownLaws, name)
const relayPrefix = `${relayHarness} `

const childRecord = (asked: ToolAnswer): O.Option<EditRecord> =>
  pipe(
    Str.split("\n")(asked.stdout),
    A.filter(Str.startsWith(relayPrefix)),
    O.liftPredicate((lines) => lines.length === 1),
    O.flatMap(A.head),
    O.flatMap((line) => EditRecord.FromJson.decodeOption(Str.slice(relayPrefix.length)(line))),
    O.filter((entry) => EditOutcome.is.Refused(entry.outcome) === (asked.code === 2)),
    O.filter((entry) => A.every(entry.failed, knownLaw) && A.every(entry.laws, ({ law }) => knownLaw(law))),
    O.filter((entry) => !O.exists(entry.diagnostic, (value) => O.exists(value.first, (law) => !knownLaw(law))))
  )

/**
 * `hook edit` for a file in another checkout: that checkout's own `hook edit`, when its `Hook.command.ts` makes one
 * and it answers with exit 0 or 2; else what the four hooks before the fold did there, its oxfmt on the file and then
 * `hook defaults`, `hook shapes` and `hook idioms`, each asked of that checkout. The judging runs under the deadline;
 * the asking of that checkout's `hook edit` and the formatting do not, because each writes the file.
 */
const elsewhere = Effect.fn("EditOnce.elsewhere")(function* (input: {
  readonly edited: Edited
  readonly payload: string
  readonly here: string
}): Effect.fn.Return<Pick<EditCall, "answer" | "child">, RepoError, Repo | Platform> {
  const asked = yield* askItsCheckout({ hook: "edit", root: input.edited.root, payload: input.payload })
  const settled = O.filter(asked, answered)
  if (O.isSome(settled)) {
    const answer = yield* withinDeadline(askedAnswer({ edited: input.edited, asked: settled.value }))
    return { answer, child: childRecord(settled.value) }
  }
  yield* formatHook(input.payload)
  const answer = yield* withinDeadline(lawHooksAnswerOn({ ...input, relay: false }))
  return { answer, child: O.none() }
})

/**
 * The laws' answer with the notice of a write that held more than formatting put before the idioms hint, so the agent
 * reads the refusals, then the notice, then the hint on exit 2, and the notice and the hint on exit 0.
 */
const withNotice = (at: {
  readonly answer: O.Option<LawHookAnswer>
  readonly done: EditDone
}): O.Option<LawHookAnswer> =>
  O.match(editNotice(at.done), {
    onNone: () => at.answer,
    onSome: (notice) =>
      pipe(
        at.answer,
        O.match({
          onNone: (): LawHookAnswer => ({ refusal: O.none(), hint: notice, refused: [] }),
          onSome: ({ refusal, hint, refused }): LawHookAnswer => ({
            refusal,
            refused,
            hint: Str.isEmpty(hint) ? notice : `${notice}\n\n${hint}`
          })
        }),
        O.some
      )
  })

/** One call of the hook: what it says, what it did to the file, the file's ending, how it ended and its judging times. */
interface EditCall {
  readonly laws: O.Option<number>
  readonly types: O.Option<number>
  readonly typeServer: O.Option<string>
  readonly skipReason: EditRecord["skipReason"]
  readonly child: O.Option<EditRecord>
  readonly answer: O.Option<LawHookAnswer>
  readonly done: O.Option<EditDone>
  readonly ending: O.Option<EditEnding>
  readonly outcome: EditOutcome
}

/** A call that judged nothing and did nothing to a file. */
const emptyCall: EditCall = {
  laws: O.none(),
  types: O.none(),
  typeServer: O.none(),
  skipReason: O.none(),
  child: O.none(),
  answer: O.none(),
  done: O.none(),
  ending: O.none(),
  outcome: "Skipped"
}

/** The ending of a file, when it is one the record names. */
const endingOf = (file: string): O.Option<EditEnding> =>
  pipe(
    Str.match(/\.([a-z]+)$/)(file),
    O.flatMap((found) => O.fromUndefinedOr(found[1])),
    O.filter(S.is(EditEnding))
  )

/** How a call that judged ended: refused when a law refused, else passed. */
const judgedAs = (answer: O.Option<LawHookAnswer>): EditOutcome =>
  O.exists(answer, ({ refusal }) => O.isSome(refusal)) ? "Refused" : "Passed"

const judgesHere = Effect.fn("EditOnce.judgesHere")(function* (input: {
  readonly local: boolean
  readonly shared: boolean
  readonly root: string
}): Effect.fn.Return<boolean, RepoError, Repo> {
  if (input.local) return true
  if (!input.shared) return false
  return yield* linkedCheckout(input.root)
})

const skipped = (reason: NonNullable<EditRecord.Encoded["skipReason"]>): EditCall => ({
  ...emptyCall,
  skipReason: O.some(reason)
})

const readOnlyEnding = /\.(?:mdx?|ya?ml|py)$/
const checkedEndings = new RegExp(`${formatted.source}|${readOnlyEnding.source}`)

const checkReadOnly = Effect.fn("EditOnce.checkReadOnly")(function* (
  file: string
): Effect.fn.Return<EditCall, never, FileSystem.FileSystem | Repo> {
  const { documentationEdit } = yield* Effect.promise(() => import("./DocumentationEdit.task.ts"))
  const result = yield* documentationEdit(file)
  const ending = endingOf(file)
  if (Result.isFailure(result)) return { ...skipped(result.failure), ending }
  const answer = O.map(result.success, (message): LawHookAnswer => ({
    refusal: O.some(message),
    hint: "",
    refused: [
      LawRefused.make({ law: Str.endsWith(".py")(file) ? "python-edit" : "document-edit", lines: 1, useful: true })
    ]
  }))
  return { ...emptyCall, ending, answer, outcome: judgedAs(answer) }
})

interface EditInput {
  readonly collect: (candidate: AdviceCandidate) => void
  readonly main: EditLedger
  readonly payload: string
  readonly here: string
  readonly fixes: EditFixes
  readonly started: number
  readonly recipient: Recipient
}

/** The endings the shared type checker answers for. */
const typedFile = /\.tsx?$/

/** The time of a stage that has something to do on this file. */
const timeOn = (at: { readonly file: string; readonly reads: RegExp; readonly ms: number }): O.Option<number> =>
  O.map(Str.match(at.reads)(at.file), () => at.ms)

/**
 * What one file is told once its laws and its type question have ended, and whether both ran out of time.
 *
 * **Details**
 *
 * `judging` is none when the laws ran out of time, and holds none when they had nothing to say. The type reply that
 * arrived meanwhile is said either way.
 *
 * @category combinators
 */
export const judgedReply = (at: {
  readonly judging: O.Option<O.Option<LawHookAnswer>>
  readonly types: O.Option<LawHookAnswer>
}): { readonly answer: O.Option<LawHookAnswer>; readonly timedOut: boolean } => ({
  answer: saidAsOne(A.getSomes([O.flatten(at.judging), at.types])),
  timedOut: O.isNone(at.judging) && O.isNone(at.types)
})

const checkSource = Effect.fn("EditOnce.checkSource")(function* (
  input: EditInput & { readonly edited: Edited }
): Effect.fn.Return<EditCall, RepoError, Repo | Platform> {
  const { edited } = input
  const local = edited.root === input.here
  const ending = endingOf(edited.file)
  const judged = { edited, payload: input.payload, here: input.here }
  const write = writtenOnce({ edited, fixes: input.fixes })
  const done = yield* local ? write : write.pipe(within(Repo.layer({ cwd: edited.root })))
  if (EditWrite.is.ChangedUnder(done.written)) return { ...skipped("ChangedUnder"), done: O.some(done), ending }
  const left = yield* timeLeft(input.started)
  const [[judging, laws], [reply, asking]] = yield* Effect.all(
    [
      lawHooksAnswerOn({
        ...judged,
        main: input.main,
        here: edited.root,
        relay: input.recipient.relay
      }).pipe(Effect.timeoutOption(left), timed),
      askTypes(edited).pipe(
        Effect.timeoutOption(Duration.min(left, Duration.millis(3500))),
        Effect.map(O.flatten),
        timed
      )
    ],
    { concurrency: 2 }
  )
  const verdict = O.filter(
    reply,
    ({ answer }) => TypeCheckAnswer.guards.Clean(answer) || TypeCheckAnswer.guards.Errors(answer)
  )
  const types = O.flatMap(verdict, ({ answer }) => {
    if (!TypeCheckAnswer.guards.Errors(answer)) return O.none()
    const words = A.map(answer.diagnostics, (d) => `${edited.file}:${d.line}:${d.column} TS${d.code}  ${d.message}`)
    return O.some({
      refusal: O.some(A.join(words, "\n")),
      hint: "",
      refused: [LawRefused.make({ law: "types", lines: words.length, useful: true })]
    })
  })
  const said = judgedReply({ judging, types })
  const answer = withNotice({ answer: said.answer, done })
  const base = said.timedOut ? skipped("TimedOut") : { ...emptyCall, outcome: judgedAs(answer) }
  return {
    ...base,
    laws: timeOn({ file: edited.file, reads: codeFile, ms: laws }),
    types: timeOn({ file: edited.file, reads: typedFile, ms: asking }),
    typeServer: O.map(verdict, ({ server }) => server),
    answer,
    done: O.some(done),
    ending
  }
})

/** Select a file once, then run only the checks for its kind. */
const editHookCall = Effect.fn("EditOnce.editHookCall")(function* (
  input: EditInput
): Effect.fn.Return<EditCall, RepoError, Repo | Platform> {
  const selected = yield* selectEdit({ payload: input.payload, endings: checkedEndings })
  if (Result.isFailure(selected)) return skipped(selected.failure)
  const edited: Edited = { ...selected.success, collect: input.collect }
  const local = edited.root === input.here
  const readOnly = readOnlyEnding.test(edited.file)
  if (!(yield* judgesHere({ local, shared: input.recipient.shared, root: edited.root }))) {
    if (readOnly) return skipped("ForeignCheckout")
    const { answer, child } = yield* elsewhere({ edited, payload: input.payload, here: input.here })
    return { ...emptyCall, child, answer, ending: endingOf(edited.file), outcome: judgedAs(answer) }
  }
  if (readOnly) return yield* checkReadOnly(edited.file)
  return yield* checkSource({ ...input, edited })
})

/**
 * A recognised `BEEP_EDIT_HARNESS` identifies the caller. An unknown name leaves the harness absent.
 * An unset or unreadable variable defaults to Claude Code.
 */
interface Recipient {
  readonly shared: boolean
  readonly harness: O.Option<PressureHarness>
  readonly relay: boolean
}

const recipientOf = Effect.fnUntraced(function* (shared: boolean): Effect.fn.Return<Recipient> {
  const raw = yield* Config.option(Config.String("BEEP_EDIT_HARNESS"))
    .parse(ConfigProvider.fromEnv({ preserveEmptyStrings: true }))
    .pipe(Effect.orElseSucceed(() => O.none<string>()))
  const harness: O.Option<PressureHarness> = O.match(raw, {
    onNone: () => O.some(PressureHarness.Enum["claude-code"]),
    onSome: (word) => (PressureHarness.is(word) ? O.some(word) : O.none())
  })
  return { harness, shared, relay: O.contains(raw, relayHarness) }
})

/** Read current or high-water RSS. Missing procfs readings remain unknown. */
const memoryOf = Effect.fnUntraced(function* (
  select: (memory: ProcMemory) => number
): Effect.fn.Return<O.Option<PeakBytes>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const text = yield* fs.readFileString("/proc/self/status").pipe(Effect.orElseSucceed(() => ""))
  const kib = select(procMemoryOf(text))
  if (kib <= 0) return O.none()
  return O.flatMap(ByteSize.toNumber(ByteSize.kibibytes(kib)), (bytes) => S.decodeOption(PeakBytes)(bytes))
})

/** The record line of one call: its counts, its ending, its times, its harness and its peak, and no path, name or code. */
interface Measurement {
  readonly source: HookSource
  readonly shared: boolean
  readonly written: DateTime.Utc
  readonly delivered: O.Option<DateTime.Utc>
  readonly began: DateTime.Utc
  readonly call: EditCall
  readonly hookDigest: O.Option<string>
  readonly total: number
  readonly advice: O.Option<FileAdvice>
  readonly harness: O.Option<PressureHarness>
  readonly startRss: O.Option<PeakBytes>
  readonly peak: O.Option<PeakBytes>
}

/** Whether this call built a program. A child that built one, or whose record cannot say, answers for a relayed pass. */
const builtBy = ({ advice, call }: Measurement): O.Option<boolean> => {
  const own = O.exists(advice, ({ built }) => built)
  return own
    ? O.some(true)
    : O.match(call.child, { onNone: () => O.some(false), onSome: (child) => child.programBuilt })
}

const higherPeak = Order.max(O.makeOrder(ByteSize.Order))

/** The parts of a call before its advice. Another checkout's program timed its own. */
const stageTimes = ({ child, done, laws, types }: EditCall) =>
  O.match(child, {
    onNone: () => ({
      fix: O.match(done, { onNone: () => 0, onSome: ({ fixMs }) => fixMs }),
      format: O.map(done, ({ formatMs }) => formatMs),
      laws,
      types,
      advice: O.none<number>()
    }),
    onSome: ({ ms }) => Struct.pick(ms, ["fix", "format", "laws", "types", "advice"])
  })

// The outer call owns session identity and elapsed time even when another checkout did the fixing.
const callerFields = (at: Measurement) => ({
  at: at.began,
  harness: at.harness,
  sessionHash: at.source.sessionHash,
  observationHash: at.source.observationHash,
  programBuilt: builtBy(at),
  ms: EditTimes.make(
    Struct.assign(stageTimes(at.call), {
      advice: at.advice.pipe(
        O.map(adviceMs),
        O.orElse(() => stageTimes(at.call).advice)
      ),
      total: at.total
    })
  )
})

// The child timed its reply to the pipe. Only the caller knows if and when the whole reply
// fit in the harness's output. Keep the larger process peak, never add two independent peaks.
const relayedRecord =
  (at: Measurement) =>
  (child: EditRecord): EditRecord =>
    EditRecord.make(
      Struct.assign(child, {
        ...callerFields(at),
        hookRoute: O.some("Relayed" as const),
        hookDigest: O.filter(child.hookDigest, (digest) => O.contains(at.hookDigest, digest)),
        peak: higherPeak(child.peak, at.peak),
        startRss: Order.isGreaterThan(O.makeOrder(ByteSize.Order))(at.peak, child.peak) ? at.startRss : child.startRss,
        diagnostic: O.zipWith(child.diagnostic, at.delivered, ({ first }, delivered) => ({
          written: at.written,
          delivered,
          first
        }))
      })
    )

const digestForCall = (at: Measurement) =>
  O.isSome(at.call.done) || O.exists(at.call.ending, (suffix) => readOnlyEnding.test(`.${suffix}`))
    ? at.hookDigest
    : O.none()

const recordOf = (at: Measurement): EditRecord => {
  if (O.isSome(at.call.child)) return relayedRecord(at)(at.call.child.value)
  const fixEnd = O.match(at.call.done, { onNone: (): FixStageEnd => "NotRun", onSome: (done) => done.fixEnd })
  const refused = O.match(at.call.answer, { onNone: A.empty, onSome: (answer) => answer.refused })
  const fixed = O.match(at.call.done, { onNone: A.empty, onSome: (done) => done.fixed })
  return EditRecord.make({
    v: 1,
    ...callerFields(at),
    hook: "edit",
    hookRevision: at.source.hookRevision,
    hookRoute: at.shared ? O.some("Shared" as const) : O.some("Local" as const),
    hookDigest: digestForCall(at),
    ending: at.call.ending,
    skipReason: at.call.skipReason,
    outcome: at.call.outcome,
    fixEnd,
    passes: O.match(at.call.done, { onNone: () => 0, onSome: (done) => done.passes }),
    deferred: O.match(at.call.done, { onNone: () => 0, onSome: (done) => done.deferred }),
    failed: O.match(at.call.done, { onNone: A.empty, onSome: (done) => done.failed }),
    laws: lawCountsOf({ fixed, refused }),
    diagnostic:
      A.isReadonlyArrayEmpty(refused) || O.isNone(at.delivered)
        ? O.none()
        : O.some({
            written: at.written,
            delivered: at.delivered.value,
            first: O.map(
              A.findFirst(refused, (entry) => entry.useful),
              (entry) => entry.law
            )
          }),
    fileBytes: O.map(at.call.done, (done) => done.fileBytes),
    typeServer: at.call.typeServer,
    startRss: at.startRss,
    peak: at.peak
  })
}

/**
 * The record the context holds, as a test gives one (`EditRecords.layerAt`, `EditRecords.layerNone`), else the record of
 * the clone the repository is in (`EditRecords.layer`).
 */
const recordsHere: Effect.Effect<EditRecordsShape, never, Repo | FileSystem.FileSystem | Path.Path> = EditRecords.pipe(
  Effect.serviceOption,
  Effect.flatMap(
    O.match({
      onNone: () => Effect.service(EditRecords).pipe(within(EditRecords.layer)),
      onSome: Effect.succeed
    })
  )
)

interface HookSource {
  readonly observationHash: O.Option<string>
  readonly hookRevision: O.Option<string>
  readonly sessionHash: O.Option<string>
}

const unknownSource: HookSource = { observationHash: O.none(), hookRevision: O.none(), sessionHash: O.none() }

const sessionPayload = S.decodeOption(
  S.fromJsonString(
    S.Struct({
      shellBatch: S.Unknown.pipe(S.OptionFromOptionalKey),
      session_id: S.Unknown.pipe(S.OptionFromOptionalKey),
      sessionId: S.Unknown.pipe(S.OptionFromOptionalKey),
      conversation_id: S.Unknown.pipe(S.OptionFromOptionalKey)
    })
  )
)

const sessionOf = (payload: ReturnType<typeof sessionPayload>) =>
  payload.pipe(
    O.flatMap((fields) =>
      pipe(
        A.getSomes([fields.session_id, fields.sessionId, fields.conversation_id]),
        A.filter(S.is(S.String)),
        A.map(Str.trim),
        A.findFirst(Str.isNonEmpty)
      )
    )
  )

// Only use the named harness's own fallback. A child can inherit unrelated thread variables.
const nativeSession = (harness: PressureHarness) => {
  const key = PressureHarness.match(harness, {
    "claude-code": () => O.some("CLAUDE_CODE_SESSION_ID"),
    codex: () => O.some("CODEX_THREAD_ID"),
    cursor: () => O.none<string>(),
    junie: () => O.none<string>(),
    grok: () => O.none<string>(),
    antigravity: () => O.none<string>()
  })
  return O.match(key, {
    onNone: () => Effect.succeedNone,
    onSome: (name) =>
      Config.option(Config.String(name))
        .parse(ConfigProvider.fromEnv())
        .pipe(
          Effect.map((value) => value.pipe(O.map(Str.trim), O.filter(Str.isNonEmpty))),
          Effect.orElseSucceed(() => O.none<string>())
        )
  })
}

// Resolve the source once per batch. The common directory scopes the digest across linked worktrees.
const sourceOf = Effect.fn("EditOnce.sourceOf")(function* (input: {
  readonly payload: string
  readonly harness: O.Option<PressureHarness>
}): Effect.fn.Return<HookSource, RepoError, Repo> {
  const repo = yield* Repo
  const result = yield* isolatedGit(repo).run(
    "git",
    ["rev-parse", "HEAD", "--path-format=absolute", "--git-common-dir"],
    { cwd: repo.cwd }
  )
  if (result.code !== 0) return unknownSource
  const [head, common] = Str.split(result.stdout, "\n")
  const hookRevision = O.fromNullishOr(head).pipe(O.filter((value) => /^[0-9a-f]{40}$/.test(value)))
  if (common === undefined || O.isNone(input.harness)) return { ...unknownSource, hookRevision }
  const harness = input.harness.value
  const payload = sessionPayload(input.payload)
  const batch = payload.pipe(
    O.flatMap((fields) => fields.shellBatch),
    O.filter(S.is(S.String)),
    O.filter((token) => /^[a-f0-9]{32}$/.test(token))
  )
  const observationHash = yield* O.match(batch, {
    onNone: () => Effect.succeedNone,
    onSome: (token) => repo.sha256(new TextEncoder().encode(token)).pipe(Effect.asSome)
  })
  const session = yield* payload.pipe(
    sessionOf,
    O.match({
      onNone: () => nativeSession(harness),
      onSome: Effect.succeedSome
    })
  )
  if (O.isNone(session)) return { hookRevision, observationHash, sessionHash: O.none() }
  const key = A.join(["edit-session-v1", common, input.harness.value, session.value], "\0")
  const hash = yield* repo.sha256(new TextEncoder().encode(key))
  return { hookRevision, observationHash, sessionHash: O.some(hash) }
})

/** What the advice step found for one file, and what it cost: the shared program and the file's own reading. */
interface FileAdvice {
  readonly hints: ReadonlyArray<string>
  readonly built: boolean
  readonly setup: number
  readonly visit: number
}

const adviceMs = ({ setup, visit }: FileAdvice): number => setup + visit

interface Ownership {
  readonly byFile: R.ReadonlyRecord<string, FileAdvice>
  readonly peak: O.Option<PeakBytes>
}

interface DeliveryCost {
  readonly delivered: O.Option<DateTime.Utc>
  readonly ownership: Ownership
}

interface TimedCall {
  readonly candidate: O.Option<AdviceCandidate>
  readonly elapsed: number
  readonly answer: O.Option<LawHookAnswer>
  readonly record: (cost: DeliveryCost) => Effect.Effect<void, never, Stdio.Stdio>
}

/** A file of a patch, which can hold files of several checkouts. */
const placeOf = ({ root, file }: AdviceCandidate): string => `${root}/${file}`

/** The time a new program must find left. No timer can stop a program being built. */
const ADVICE_RESERVE = Duration.seconds(5)

/**
 * Whether the advice may start building a program, with this much of {@link EDIT_HOOK_DEADLINE} left for the patch.
 *
 * **Details**
 *
 * The refusals and the type reply wait for the advice, and the harness kills the hook 5 s after the deadline. A
 * program that starts with the reserve left therefore has 10 s before their reply is lost. With less left, the reply
 * goes out without the advice.
 *
 * @category predicates
 */
export const adviceFits: (left: Duration.Duration) => boolean = Duration.isGreaterThanOrEqualTo(ADVICE_RESERVE)

/**
 * The files that share a program: those of one checkout. A file that changes the globals of a program has its own.
 *
 * @category converting
 */
export const adviceGroups = (
  candidates: ReadonlyArray<AdviceCandidate>
): ReadonlyArray<A.NonEmptyReadonlyArray<AdviceCandidate>> =>
  R.values(A.groupBy(candidates, (candidate) => (candidate.separate ? placeOf(candidate) : candidate.root)))

// Charge every file the whole program setup plus its own visit. Files skipped for time have no entry.
const groupAdvice = Effect.fn("EditOnce.groupAdvice")(function* (at: {
  readonly started: number
  readonly group: A.NonEmptyReadonlyArray<AdviceCandidate>
}): Effect.fn.Return<ReadonlyArray<readonly [string, FileAdvice]>, never, Platform> {
  const left = yield* timeLeft(at.started)
  if (!adviceFits(left)) return []
  const { root } = A.headNonEmpty(at.group)
  const files = A.dedupe(A.map(at.group, ({ file }) => file))
  const [found, setup] = yield* Effect.flatMap(
    Effect.promise(() => import("../Laws/SchemaOperations.check.ts")),
    ({ ownershipByFile }) => ownershipByFile({ root, files })
  ).pipe(
    within(Repo.layer({ cwd: root })),
    Effect.catchCause((cause) =>
      Effect.logDebug("The schema advice failed; the edit is judged without it", cause).pipe(Effect.as([]))
    ),
    Effect.timeoutOption(left),
    timed
  )
  const readers = R.fromIterableWith(O.getOrElse(found, A.empty), ({ file, read }) => [file, read] as const)
  return yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file): Effect.fn.Return<readonly [string, FileAdvice]> {
      const reader = R.get(readers, file)
      const read = reader.pipe(O.getOrElse(() => A.empty<string>))
      const [hints, visit] = yield* Effect.sync(read).pipe(
        Effect.catchCause(() => Effect.succeed(A.empty<string>())),
        timed
      )
      // Out of time, the program was already being built, so its cost was paid.
      return [`${root}/${file}`, { hints, built: O.isNone(found) || O.isSome(reader), setup, visit }] as const
    }),
    { concurrency: 1 }
  )
})

// The final process peak and the delivery timestamp still include the entire patch.
const ownershipOf = Effect.fn("EditOnce.ownershipOf")(function* (at: {
  readonly started: number
  readonly calls: ReadonlyArray<TimedCall>
}): Effect.fn.Return<Ownership, never, Platform> {
  const candidates = A.getSomes(A.map(at.calls, ({ candidate }) => candidate))
  if (A.isReadonlyArrayEmpty(candidates)) return { byFile: {}, peak: O.none() }
  const groups = yield* Effect.forEach(
    adviceGroups(candidates),
    (group) => groupAdvice({ started: at.started, group }),
    { concurrency: 1 }
  )
  const peak = yield* memoryOf((memory) => memory.peakKib)
  return { byFile: R.fromEntries(A.flatten(groups)), peak }
})

/** What the advice step gave one call: none when the call asked for nothing or its program had no time to start. */
const adviceOf = (at: { readonly ownership: Ownership; readonly call: Pick<TimedCall, "candidate"> }) =>
  O.flatMap(at.call.candidate, (candidate) => R.get(at.ownership.byFile, placeOf(candidate)))

/**
 * Each file keeps its own deadline, including the full shared setup. Late advice cannot
 * change a refusal that the file's laws already returned.
 *
 * @category predicates
 */
export const adviceInTime = (cost: {
  readonly elapsed: number
  readonly setup: number
  readonly visit: number
}): boolean => Duration.isLessThan(Duration.millis(cost.elapsed + cost.setup + cost.visit), EDIT_HOOK_DEADLINE)

const withOwnership =
  (ownership: Ownership) =>
  (call: TimedCall): O.Option<LawHookAnswer> => {
    const advice = adviceOf({ ownership, call })
    if (O.isNone(advice) || A.isReadonlyArrayEmpty(advice.value.hints)) return call.answer
    const { hints, setup, visit } = advice.value
    if (!adviceInTime({ elapsed: call.elapsed, setup, visit })) return call.answer
    const hint = A.join(hints, "\n")
    return call.answer.pipe(
      O.match({
        onNone: (): LawHookAnswer => ({ refusal: O.none(), refused: [], hint }),
        onSome: (answer) => ({ ...answer, hint: Str.isEmpty(answer.hint) ? hint : A.join([answer.hint, hint], "\n") })
      }),
      O.some
    )
  }

// hereRepo starts in the hook source directory. Read once per batch and let a missing file leave the digest unknown.
const hookDigestOf = Effect.fn("EditOnce.hookDigestOf")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const sources = yield* Effect.forEach(
    [
      "EditOnce.task.ts",
      "../Check/TypeSocket.task.ts",
      "../Check/TypeServer.command.ts",
      "EditHook.task.ts",
      "DocumentationEdit.task.ts",
      "EditStage.data.ts",
      "../Laws/internal/listed.ts",
      "../Laws/internal/ledger.ts",
      "../Laws/LoopLaws.check.ts",
      "../Laws/Shapes.check.ts",
      "../Laws/UnrunExamples.check.ts",
      "../Laws/SchemaOperations.check.ts",
      "../Laws/internal/schemaOperationsCode.ts"
    ],
    (file) => repo.text(repo.resolve(file)),
    { concurrency: 1 }
  )
  return yield* repo.sha256(new TextEncoder().encode(A.join(sources, "\0")))
})

/** Time one file separately, then record delivery only once the whole reply has been emitted. */
const recordedCall = Effect.fn("EditOnce.recordedCall")(function* (input: {
  readonly main: EditLedger
  readonly recipient: Recipient
  readonly source: Effect.Effect<HookSource, never, Repo>
  readonly digest: Effect.Effect<O.Option<string>, never, Repo>
  readonly startRss: O.Option<PeakBytes>
  readonly written: DateTime.Utc
  readonly payload: string
  readonly here: string
  readonly fixes: EditFixes
}): Effect.fn.Return<O.Option<TimedCall>, never, Repo | Platform> {
  const began = yield* DateTime.now
  const started = yield* Clock.currentTimeMillis
  const source = yield* input.source
  const hookDigest = yield* input.digest
  const candidates: Array<AdviceCandidate> = []
  const collect = (candidate: AdviceCandidate): void => {
    candidates.push(candidate)
  }
  const call = yield* editHookCall({ ...input, started, collect }).pipe(
    Effect.catchCause((cause) =>
      Effect.logDebug("The edit hook failed; a hook never stops an edit", cause).pipe(
        Effect.as<EditCall>({ ...emptyCall, outcome: "Erred" })
      )
    )
  )
  const total = yield* msSince(started)
  const { harness, relay } = input.recipient
  const records = yield* relay ? Effect.succeedNone : Effect.asSome(recordsHere)
  const peak = yield* memoryOf((memory) => memory.peakKib)
  const candidate = O.filter(
    A.head(candidates),
    () => EditOutcome.is.Passed(call.outcome) || EditOutcome.is.Refused(call.outcome)
  )
  const record = Effect.fnUntraced(function* ({
    delivered,
    ownership
  }: DeliveryCost): Effect.fn.Return<void, never, Stdio.Stdio> {
    const advice = adviceOf({ ownership, call: { candidate } })
    const line = yield* Effect.try({
      try: () =>
        recordOf({
          began,
          call,
          source,
          shared: input.recipient.shared,
          hookDigest,
          total: total + O.match(advice, { onNone: () => 0, onSome: adviceMs }),
          advice,
          harness,
          startRss: input.startRss,
          peak: O.isSome(candidate) ? higherPeak(peak, ownership.peak) : peak,
          written: input.written,
          delivered
        }),
      catch: () => Unencodable.make({ message: "The edit hook's record line" })
    }).pipe(Effect.option)
    if (O.isNone(line)) return
    if (O.isSome(records)) return yield* records.value.append(line.value)
    const encoded = yield* EditRecord.FromJson.encodeEffect(line.value).pipe(Effect.option)
    yield* sayOnStandardOutput({ line: O.map(encoded, (value) => relayPrefix + value), what: "The edit record" })
  })
  return O.some({ answer: call.answer, record, candidate, elapsed: total })
})

interface Delivery {
  readonly refused: boolean
  readonly complete: number
}

/**
 * Cursor's answer: the words of every file's answer, as the JSON whose `additional_context` reaches the agent, on
 * standard output with exit 0, because Cursor gives the agent nothing of standard error. Nothing when no file said
 * anything.
 */
const replyToCursor = Effect.fn("EditOnce.replyToCursor")(function* (
  answers: ReadonlyArray<O.Option<LawHookAnswer>>
): Effect.fn.Return<Delivery, never, Stdio.Stdio> {
  const { line, complete } = cursorDeliveryOf(A.map(answers, (answer) => O.flatMap(answer, answerWords)))
  const sent = yield* sayOnStandardOutput({ line, what: "The reply to Cursor" })
  return { refused: false, complete: sent ? complete : 0 }
})

/**
 * Says the answers of one call's files, in file order, and counts the files whose words went out.
 *
 * **Details**
 *
 * With no refusal, the advice of every file goes out as one JSON object on standard output, because a harness reads
 * one object there and loses the advice when it finds more. When any file refused, the words of every file go to
 * standard error, the advice of the files that passed among them, because on exit 2 the agent is given nothing else.
 *
 * @category programs
 */
export const deliver = Effect.fn("EditOnce.deliver")(function* (input: {
  readonly answers: ReadonlyArray<O.Option<LawHookAnswer>>
  readonly recipient: Recipient
}): Effect.fn.Return<Delivery, never, Stdio.Stdio> {
  const { answers, recipient } = input
  if (O.contains(recipient.harness, PressureHarness.Enum.cursor)) return yield* replyToCursor(answers)
  const said = A.filterMap(answers, Filter.fromPredicateOption(O.flatMap(answerWords)))
  const refused = A.some(
    answers,
    O.exists((answer: LawHookAnswer) => O.isSome(answer.refusal))
  )
  if (refused) {
    yield* Effect.forEach(said, (words) => refuse(words).pipe(Effect.catchTag("HookRefused", () => Effect.void)), {
      concurrency: 1,
      discard: true
    })
    return { refused, complete: answers.length }
  }
  const sent = A.isReadonlyArrayEmpty(said) || (yield* sayAdvice(A.join(said, replySeparator)))
  return { refused, complete: sent ? answers.length : 0 }
})

/**
 * The program of `hook edit`: the refusals on standard error with exit 2, the notice and the idioms hint after them;
 * else the notice and the idioms hint on standard output with exit 0; else nothing with exit 0. A payload that names
 * several files is judged one file at a time, and the call refuses at the end when any of them refused; the words of
 * all its files then go to standard error, and otherwise their advice goes out as one JSON object. For Cursor
 * (`BEEP_EDIT_HARNESS=cursor`) the same words go out as one `CursorEditReply` on standard output, with exit 0.
 *
 * @category programs
 */
export const editHookMain = Effect.fn("EditOnce.editHookMain")(function* (input: {
  readonly payload: string
  readonly shared: boolean
}): Effect.fn.Return<void, HookRefused, Platform | Stdio.Stdio> {
  const written = yield* DateTime.now
  const started = yield* Clock.currentTimeMillis
  const startRss = yield* memoryOf((memory) => memory.residentKib)
  const recipient = yield* recipientOf(input.shared)
  const source = yield* Effect.cached(
    sourceOf({ payload: input.payload, harness: recipient.harness }).pipe(
      Effect.catchCause(() => Effect.succeed(unknownSource))
    )
  )
  const digest = yield* Effect.cached(
    hookDigestOf().pipe(
      Effect.asSome,
      Effect.catchCause(() => Effect.succeedNone)
    )
  )
  const main = editLedger()
  const payloads = payloadsOf(input.payload)
  const measured = yield* Effect.forEach(
    payloads,
    (one) =>
      fromHere((here) =>
        recordedCall({
          payload: one,
          here,
          fixes: hereFixes,
          written,
          startRss,
          recipient,
          source,
          digest,
          main
        })
      ),
    { concurrency: 1 }
  )
  const calls = A.getSomes(measured)
  const ownership = yield* ownershipOf({ started, calls })
  const answers = A.map(calls, withOwnership(ownership))
  const { refused, complete } = yield* deliver({ answers, recipient })
  const delivered = yield* DateTime.now
  yield* Effect.forEach(
    calls,
    (call, index) => call.record({ delivered: index < complete ? O.some(delivered) : O.none(), ownership }),
    {
      concurrency: 1,
      discard: true
    }
  )
  if (refused) return yield* HookRefused.make({})
})

/**
 * Shared entry point with independent session fields and a harness fallback.
 * Older callers continue to load {@link editHookMain}.
 *
 * @category programs
 */
export const editHookWithSession = editHookMain
