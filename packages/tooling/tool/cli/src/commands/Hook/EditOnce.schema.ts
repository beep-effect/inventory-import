/**
 * What `hook edit` did with one edit, and the line it appends for it to the record every checkout of the clone shares.
 * The one thing not to break: a record line holds law names, counts, an ending and times, never a path, a file name, a
 * line or any of the file's text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { ImportRepair } from "../Fix/Fix.schema.ts"
import { EditWrite } from "./Hook.schema.ts"

/** A count from one. */
const FromOne = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * How the fixing of the edited file ended
 *
 * **Details**
 *
 * `NotRun`: no fix was asked (a file that is not code, or another checkout's). `Settled`: the fixes and the import
 * repairs ran and their text was kept. `Unsettled`: the fixes still wrote at their last pass. `Unreadable`: the text
 * did not parse, so nothing was fixed. `Broken`: the fixes or the import repairs made text that does not parse.
 * `Erred`: a fix stopped, or the stage failed. `OutOfTime`: the stage passed its bound. Every end but `Settled` leaves
 * the file as formatted only.
 *
 * @category models
 */
export const FixStageEnd = LiteralKit([
  "NotRun",
  "Settled",
  "Unsettled",
  "Unreadable",
  "Broken",
  "Erred",
  "OutOfTime"
]).pipe($I.annotate("FixStageEnd", { description: "How the fixing of the edited file ended" }))

export type FixStageEnd = typeof FixStageEnd.Type

export declare namespace FixStageEnd {
  /**
   * `FixStageEnd` as it is written.
   *
   * @category models
   */
  export type Encoded = "NotRun" | "Settled" | "Unsettled" | "Unreadable" | "Broken" | "Erred" | "OutOfTime"
}

/**
 * How one call of the edit hook ended
 *
 * **Details**
 *
 * `Passed`: it said nothing or a hint, with exit 0. `Refused`: a law refused, with exit 2. `Skipped`: it judged
 * nothing (a payload it could not read, a file it does not read, a file that changed under it, laws past the
 * deadline). `Erred`: the hook itself failed and said nothing.
 *
 * @category models
 */
export const EditOutcome = LiteralKit(["Passed", "Refused", "Skipped", "Erred"]).pipe(
  $I.annotate("EditOutcome", { description: "How one call of the edit hook ended" })
)

export type EditOutcome = typeof EditOutcome.Type

export declare namespace EditOutcome {
  /**
   * `EditOutcome` as it is written.
   *
   * @category models
   */
  export type Encoded = "Passed" | "Refused" | "Skipped" | "Erred"
}

/**
 * The ending of a file the edit hook formats, without its dot: the only word of a record line that comes from the file
 *
 * @category models
 */
// literal-case: file endings, as the file's name writes them
export const EditEnding = LiteralKit([
  "ts",
  "tsx",
  "mts",
  "cts",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "json",
  "jsonc",
  "css"
]).pipe(
  $I.annotate("EditEnding", {
    description: "The ending of a file the edit hook formats, without its dot"
  })
)

export type EditEnding = typeof EditEnding.Type

export declare namespace EditEnding {
  /**
   * `EditEnding` as it is written.
   *
   * @category models
   */
  export type Encoded = "ts" | "tsx" | "mts" | "cts" | "js" | "jsx" | "mjs" | "cjs" | "json" | "jsonc" | "css"
}

/**
 * The places one law's safe fix rewrote in the edited file.
 *
 * @category models
 */
export class LawFixed extends S.Opaque<LawFixed, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The law, as `bun run beep laws <name>` names it" })),
    places: FromOne.pipe(S.annotateKey({ description: "How many places its fix rewrote, over every pass" }))
  }).pipe($I.annotate("LawFixed", { description: "The places one law's safe fix rewrote in the edited file" }))
) {}

export declare namespace LawFixed {
  /**
   * `LawFixed` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly places: number
  }
}

/**
 * What one judging law said when it refused the written file.
 *
 * @category models
 */
export class LawRefused extends S.Opaque<LawRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The law, as `bun run beep laws <name>` names it" })),
    lines: FromOne.pipe(
      S.annotateKey({ description: "The lines of its refusal: one a place it names, with any heading it writes" })
    )
  }).pipe($I.annotate("LawRefused", { description: "What one judging law said when it refused the written file" }))
) {}

export declare namespace LawRefused {
  /**
   * `LawRefused` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly lines: number
  }
}

/**
 * What `hook edit` did with one edit: what it wrote, what the fixes and repairs made of the text, and how long the
 * fixing took.
 *
 * **Details**
 *
 * `fixed` and `repaired` hold what the written text carries: they are empty when nothing was written, or when the
 * fixing ended other than `Settled` and the file was formatted only.
 *
 * @category models
 */
export class EditDone extends S.Opaque<EditDone, { readonly brand: unique symbol }>()(
  S.Struct({
    written: EditWrite.pipe(S.annotateKey({ description: "What the hook did to the file it read" })),
    formatted: S.Boolean.pipe(S.annotateKey({ description: "Whether oxfmt changed the text it was given" })),
    fixEnd: FixStageEnd.pipe(S.annotateKey({ description: "How the fixing ended" })),
    passes: S.Natural.pipe(S.annotateKey({ description: "How many passes the safe fixes ran" })),
    fixed: S.Array(LawFixed.pipe(S.annotateKey({ description: "One law whose fix the written text carries" }))).pipe(
      S.annotateKey({ description: "The laws whose fixes the written text carries" })
    ),
    repaired: S.Array(ImportRepair.pipe(S.annotateKey({ description: "One repair of the imports law" }))).pipe(
      S.annotateKey({ description: "The repairs of the imports law the written text carries" })
    ),
    deferred: S.Natural.pipe(S.annotateKey({ description: "The rewrites the last pass left unwritten" })),
    failed: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One law whose fix stopped" }))).pipe(
      S.annotateKey({ description: "The laws whose fix stopped on the text" })
    ),
    fixMs: S.Natural.pipe(
      S.annotateKey({ description: "How long the fixing stage took, in whole milliseconds; 0 when it did not run" })
    )
  }).pipe($I.annotate("EditDone", { description: "What hook edit did with one edit" }))
) {}

export declare namespace EditDone {
  /**
   * `EditDone` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly written: EditWrite.Encoded
    readonly formatted: boolean
    readonly fixEnd: FixStageEnd.Encoded
    readonly passes: number
    readonly fixed: ReadonlyArray<LawFixed.Encoded>
    readonly repaired: ReadonlyArray<ImportRepair.Encoded>
    readonly deferred: number
    readonly failed: ReadonlyArray<string>
    readonly fixMs: number
  }
}

/**
 * One law's counts in one call: the places its fix rewrote, and the lines its refusal said.
 *
 * **Details**
 *
 * `refusedLines` is not a count of places: the judging laws hand the hook their report as rendered lines, so it counts
 * those lines, a heading or a summary line among them. A law that refuses one place says one line or more.
 *
 * @category models
 */
export class LawCount extends S.Opaque<LawCount, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The law, as `bun run beep laws <name>` names it" })),
    fixed: S.Natural.pipe(S.annotateKey({ description: "How many places its fix rewrote in the written file" })),
    refusedLines: S.Natural.pipe(
      S.annotateKey({ description: "How many lines its refusal said, headings and summary lines included; not places" })
    )
  }).pipe($I.annotate("LawCount", { description: "One law's counts in one call of the edit hook" }))
) {}

export declare namespace LawCount {
  /**
   * `LawCount` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly fixed: number
    readonly refusedLines: number
  }
}

/**
 * How long one call took, in whole milliseconds.
 *
 * @category models
 */
export class EditTimes extends S.Opaque<EditTimes, { readonly brand: unique symbol }>()(
  S.Struct({
    fix: S.Natural.pipe(
      S.annotateKey({
        description:
          "The fixing stage, from before the fixes are built to after the repair, measured when it returns: a pass the 5 s bound cannot interrupt shows its whole time"
      })
    ),
    total: S.Natural.pipe(S.annotateKey({ description: "The whole call, from reading the payload to the record" }))
  }).pipe($I.annotate("EditTimes", { description: "How long one call of the edit hook took, in milliseconds" }))
) {}

export declare namespace EditTimes {
  /**
   * `EditTimes` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly fix: number
    readonly total: number
  }
}

/**
 * One line of the edit hook's record: when a call began, how it ended, each law's counts and how long it took
 *
 * **Details**
 *
 * One line a call, appended to `<git common dir>/beep/edit-hook.ndjson`, which every worktree of the clone shares.
 * `laws` names only the laws that fixed or refused something. There is no path, no file name, no line and no code:
 * `ending` and the law names are the only words.
 *
 * @category models
 */
export class EditRecord extends S.Opaque<EditRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    v: S.Literal(1).pipe(S.annotateKey({ description: "The line's version" })),
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the call began" })),
    // literal-case: typed on the command line (`beep hook edit`), so a later hook can share the file
    hook: S.Literal("edit").pipe(S.annotateKey({ description: "The hook that wrote the line" })),
    ending: EditEnding.pipe(
      S.annotateKey({ description: "The edited file's ending; none when no file was read" }),
      S.OptionFromOptionalKey
    ),
    outcome: EditOutcome.pipe(S.annotateKey({ description: "How the call ended" })),
    fixEnd: FixStageEnd.pipe(S.annotateKey({ description: "How the fixing ended" })),
    passes: S.Natural.pipe(S.annotateKey({ description: "How many passes the safe fixes ran" })),
    deferred: S.Natural.pipe(S.annotateKey({ description: "The rewrites the last pass left unwritten" })),
    failed: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One law whose fix stopped" }))).pipe(
      S.annotateKey({ description: "The laws whose fix stopped on the text" })
    ),
    laws: S.Array(LawCount.pipe(S.annotateKey({ description: "One law that fixed or refused something" }))).pipe(
      S.annotateKey({ description: "Each law that fixed or refused something, with its counts" })
    ),
    ms: EditTimes.pipe(S.annotateKey({ description: "How long the call took" }))
  }).pipe($I.annotate("EditRecord", { description: "One line of the edit hook's record" }))
) {}

export declare namespace EditRecord {
  /**
   * `EditRecord` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly v: 1
    readonly at: string
    readonly hook: "edit"
    readonly ending?: EditEnding.Encoded
    readonly outcome: EditOutcome.Encoded
    readonly fixEnd: FixStageEnd.Encoded
    readonly passes: number
    readonly deferred: number
    readonly failed: ReadonlyArray<string>
    readonly laws: ReadonlyArray<LawCount.Encoded>
    readonly ms: EditTimes.Encoded
  }
}

/**
 * One line of the edit hook's record as JSON text, as it is appended and read back.
 *
 * @category models
 */
export const EditRecordText = S.fromJsonString(EditRecord).pipe(
  $I.annotate("EditRecordText", { description: "One line of the edit hook's record, as JSON text" })
)

export type EditRecordText = typeof EditRecordText.Type

export declare namespace EditRecordText {
  /**
   * `EditRecordText` as it is written.
   *
   * @category models
   */
  export type Encoded = string
}

/** Words joined as a sentence lists them: `a`, `a and b`, `a, b, and c`. */
const listed = (words: ReadonlyArray<string>): string => {
  const last = A.last(words)
  const before = A.dropRight(words, 1)
  if (O.isNone(last) || A.isReadonlyArrayEmpty(before)) return A.join(words, "")
  const comma = before.length > 1 ? "," : ""
  return `${A.join(before, ", ")}${comma} and ${last.value}`
}

/** One law's fix as the notice says it: `option-identity (2 places)`. */
const fixedWords = ({ law, places }: LawFixed): string => `${law} (${places} ${places === 1 ? "place" : "places"})`

/** What the hook did to the text beyond formatting, as the notice says it, and the formatting after it. */
const didWords = (done: EditDone): ReadonlyArray<string> =>
  A.flatten([
    A.match(done.fixed, {
      onEmpty: A.empty,
      onNonEmpty: (laws) => [`applied the safe fixes of ${listed(A.map(laws, fixedWords))}`]
    }),
    A.match(done.repaired, { onEmpty: A.empty, onNonEmpty: () => ["repaired its imports"] }),
    done.formatted ? ["formatted it"] : []
  ])

/** The notice's second sentence: what the agent does about it. */
const readFirst = "The file on disk now differs from what you wrote, so read it before your next edit."

/**
 * What the agent is told when `hook edit` wrote more than formatting: which laws' fixes it applied, that it repaired
 * the imports, and that the file on disk differs, so the agent reads it before its next edit. None when the hook wrote
 * nothing, or formatting alone.
 *
 * **Example** (A fix and the formatting written)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { EditDone, LawFixed, editNotice } from "./EditOnce.schema.ts"
 *
 * const done = EditDone.make({
 *   written: "Written",
 *   formatted: true,
 *   fixEnd: "Settled",
 *   passes: 2,
 *   fixed: [LawFixed.make({ law: "hazards", places: 1 })],
 *   repaired: [],
 *   deferred: 0,
 *   failed: [],
 *   fixMs: 12
 * })
 * O.getOrElse(editNotice(done), () => "")
 * // => "The hook changed this file after your edit: it applied the safe fixes of hazards (1 place) and formatted it.
 * //     The file on disk now differs from what you wrote, so read it before your next edit."
 * ```
 *
 * @category converting
 */
export const editNotice = (done: EditDone): O.Option<string> =>
  EditWrite.is.Written(done.written) &&
  (A.isReadonlyArrayNonEmpty(done.fixed) || A.isReadonlyArrayNonEmpty(done.repaired))
    ? O.some(`The hook changed this file after your edit: it ${listed(didWords(done))}. ${readFirst}`)
    : O.none()

/** The sum of the counts `count` reads off the entries of `law`. */
const countOf =
  <Entry extends { readonly law: string }>(count: (entry: Entry) => number) =>
  (at: { readonly entries: ReadonlyArray<Entry>; readonly law: string }): number =>
    A.reduce(at.entries, 0, (sum, entry) => (entry.law === at.law ? sum + count(entry) : sum))

/** The places of one law's fix. */
const placesOf = countOf((fixed: LawFixed) => fixed.places)

/** The lines of one law's refusal. */
const linesOf = countOf((refused: LawRefused) => refused.lines)

/**
 * Each law's counts for a record line: the laws whose fixes the written text carries, then the laws that refused it,
 * each named once.
 *
 * **Example** (A law that fixed and one that refused)
 *
 * ```ts
 * import { LawFixed, LawRefused, lawCountsOf } from "./EditOnce.schema.ts"
 *
 * lawCountsOf({
 *   fixed: [LawFixed.make({ law: "hazards", places: 2 })],
 *   refused: [LawRefused.make({ law: "shapes", lines: 3 })]
 * }).map(({ law, fixed, refusedLines }) => [law, fixed, refusedLines])
 * // => [["hazards", 2, 0], ["shapes", 0, 3]]
 * ```
 *
 * @category converting
 */
export const lawCountsOf = (at: {
  readonly fixed: ReadonlyArray<LawFixed>
  readonly refused: ReadonlyArray<LawRefused>
}): ReadonlyArray<LawCount> =>
  pipe(
    A.map(at.fixed, ({ law }) => law),
    A.appendAll(A.map(at.refused, ({ law }) => law)),
    A.dedupe,
    A.map((law) =>
      LawCount.make({
        law,
        fixed: placesOf({ entries: at.fixed, law }),
        refusedLines: linesOf({ entries: at.refused, law })
      })
    )
  )
