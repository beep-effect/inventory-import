/**
 * What `hook edit` did with one edit, and the line it appends for it to the record every checkout of the clone shares.
 * The one thing not to break: a record line holds law names, counts, an ending and times, never a path, a file name, a
 * line or any of the file's text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { PeakBytes, PressureHarness } from "../Check/Pressure.schema.ts"
import { Sha256Hex } from "../Ci/PrePushWorkflows.schema.ts"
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
 * @see {@link FixStageEnd.Encoded} for the input alternatives including `"NotRun"` and `"Settled"`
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
   * @see {@link FixStageEnd} for the schema that distinguishes the cases including `"NotRun"` and `"Settled"`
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
 * @see {@link EditOutcome.Encoded} for the input alternatives including `"Passed"` and `"Refused"`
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
   * @see {@link EditOutcome} for the schema that distinguishes the cases including `"Passed"` and `"Refused"`
   * @category models
   */
  export type Encoded = "Passed" | "Refused" | "Skipped" | "Erred"
}

/**
 * The ending of a file the edit hook checks, without its dot
 *
 * **Details**
 *
 * It is the only word of a record line that comes from the file.
 *
 * @see {@link EditEnding.Encoded} for the input alternatives including `"ts"` and `"tsx"`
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
  "css",
  "md",
  "mdx",
  "yaml",
  "yml",
  "py"
]).pipe(
  $I.annotate("EditEnding", {
    description: "The ending of a file the edit hook checks, without its dot"
  })
)

export type EditEnding = typeof EditEnding.Type

export declare namespace EditEnding {
  /**
   * `EditEnding` as it is written.
   *
   * @see {@link EditEnding} for the schema that distinguishes the cases including `"ts"` and `"tsx"`
   * @category models
   */
  export type Encoded =
    | "ts"
    | "tsx"
    | "mts"
    | "cts"
    | "js"
    | "jsx"
    | "mjs"
    | "cjs"
    | "json"
    | "jsonc"
    | "css"
    | "md"
    | "mdx"
    | "yaml"
    | "yml"
    | "py"
}

/**
 * The places one law's safe fix rewrote in the edited file
 *
 * @see {@link LawFixed.Encoded} for the `law` and `places` fields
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
   * @see {@link LawFixed} for the schema that checks the `law` and `places` fields
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly places: number
  }
}

/**
 * What one judging law said when it refused the written file
 *
 * @see {@link LawRefused.Encoded} for fields such as `law` and `useful`
 * @category models
 */
export class LawRefused extends S.Opaque<LawRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The law, as `bun run beep laws <name>` names it" })),
    useful: S.Boolean.pipe(S.annotateKey({ description: "A finding names the mistake and its correction" })),
    lines: FromOne.pipe(
      S.annotateKey({ description: "The lines of its refusal: one a place it names, with any heading it writes" })
    )
  }).pipe($I.annotate("LawRefused", { description: "What one judging law said when it refused the written file" }))
) {}

export declare namespace LawRefused {
  /**
   * `LawRefused` as it is written.
   *
   * @see {@link LawRefused} for the schema that checks fields such as `law` and `useful`
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly useful: boolean
    readonly lines: number
  }
}

/** How the fixing of an edit ended, and how many passes it ran: what the hook says and what its record keeps. */
const fixStage = {
  fixEnd: FixStageEnd.pipe(S.annotateKey({ description: "How the fixing ended" })),
  passes: S.Natural.pipe(S.annotateKey({ description: "How many passes the safe fixes ran" }))
}

/** What the fixing of an edit left: the rewrites left unwritten and the laws whose fix stopped. */
const fixLeft = {
  deferred: S.Natural.pipe(S.annotateKey({ description: "The rewrites the last pass left unwritten" })),
  failed: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One law whose fix stopped" }))).pipe(
    S.annotateKey({ description: "The laws whose fix stopped on the text" })
  )
}

/**
 * What hook edit did with one edit
 *
 * **Details**
 *
 * What it wrote, what the fixes and repairs made of the text, and how long the fixing took. `fixed` and `repaired` hold what the written text carries: they are empty when nothing was written, or when the
 * fixing ended other than `Settled` and the file was formatted only.
 *
 * @see {@link EditDone.Encoded} for fields such as `fileBytes` and `written`
 * @see {@link FixStageEnd} for the outcome of the fix stage
 * @category models
 */
export class EditDone extends S.Opaque<EditDone, { readonly brand: unique symbol }>()(
  S.Struct({
    fileBytes: PeakBytes.pipe(S.annotateKey({ description: "Original file size before fixing or formatting" })),
    written: EditWrite.pipe(S.annotateKey({ description: "What the hook did to the file it read" })),
    formatted: S.Boolean.pipe(S.annotateKey({ description: "Whether oxfmt changed the text it was given" })),
    ...fixStage,
    fixed: S.Array(LawFixed).pipe(S.annotateKey({ description: "The laws whose fixes the written text carries" })),
    repaired: S.Array(ImportRepair.pipe(S.annotateKey({ description: "One repair of the imports law" }))).pipe(
      S.annotateKey({ description: "The repairs of the imports law the written text carries" })
    ),
    ...fixLeft,
    fixMs: S.Natural.pipe(
      S.annotateKey({ description: "How long the fixing stage took, in whole milliseconds; 0 when it did not run" })
    ),
    formatMs: S.Natural.pipe(
      S.annotateKey({ description: "How long the formatting took, in whole milliseconds; 0 when it did not run" })
    )
  }).pipe($I.annotate("EditDone", { description: "What hook edit did with one edit" }))
) {}

export declare namespace EditDone {
  /**
   * `EditDone` as it is written.
   *
   * @see {@link EditDone} for the schema that checks fields such as `fileBytes` and `written`
   * @category models
   */
  export interface Encoded {
    readonly fileBytes: number
    readonly written: EditWrite.Encoded
    readonly formatted: boolean
    readonly fixEnd: FixStageEnd.Encoded
    readonly passes: number
    readonly fixed: ReadonlyArray<LawFixed.Encoded>
    readonly repaired: ReadonlyArray<ImportRepair.Encoded>
    readonly deferred: number
    readonly failed: ReadonlyArray<string>
    readonly fixMs: number
    readonly formatMs: number
  }
}

/**
 * One law's counts in one call of the edit hook
 *
 * **Details**
 *
 * The places its fix rewrote, and the lines its refusal said. `refusedLines` is not a count of places: the judging laws hand the hook their report as rendered lines, so it counts
 * those lines, a heading or a summary line among them. A law that refuses one place says one line or more.
 *
 * @see {@link LawCount.Encoded} for fields such as `law` and `fixed`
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
   * @see {@link LawCount} for the schema that checks fields such as `law` and `fixed`
   * @category models
   */
  export interface Encoded {
    readonly law: string
    readonly fixed: number
    readonly refusedLines: number
  }
}

/**
 * How long one call of the edit hook took, in milliseconds
 *
 * **Details**
 *
 * Each time is in whole milliseconds. The laws and the type question run at once, so the parts can add up to more than
 * the whole. A part is absent when the call did not run it, and on every line written before the parts were recorded.
 *
 * @see {@link EditTimes.Encoded} for fields such as `fix` and `total`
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
    format: S.Natural.pipe(
      S.annotateKey({
        description: "The checkout's formatter on the text the fixes left"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    laws: S.Natural.pipe(
      S.annotateKey({
        description: "The judging laws on the written file, with the hints read from its syntax"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    types: S.Natural.pipe(
      S.annotateKey({
        description: "The question to the shared type checker, answered or not"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    advice: S.Natural.pipe(
      S.annotateKey({
        description:
          "The schema advice, only on lines of hook versions that gave it: the program the patch's files shared, and this file's own reading"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    total: S.Natural.pipe(S.annotateKey({ description: "The whole call, from reading the payload to the record" }))
  }).pipe($I.annotate("EditTimes", { description: "How long one call of the edit hook took, in milliseconds" }))
) {}

export declare namespace EditTimes {
  /**
   * `EditTimes` as it is written.
   *
   * @see {@link EditTimes} for the schema that checks fields such as `fix` and `total`
   * @category models
   */
  export interface Encoded {
    readonly fix: number
    readonly format?: number
    readonly laws?: number
    readonly types?: number
    readonly advice?: number
    readonly total: number
  }
}

/**
 * One line of the edit hook's record
 *
 * **Details**
 *
 * When a call began, how it ended, each law's counts, how long it took, which harness ran it and its peak memory.
 * One line a call, appended to `<git common dir>/beep/edit-hook.ndjson`, which every worktree of the clone shares.
 * `laws` names only the laws that fixed or refused something. There is no path, no file name, no line and no code:
 * `ending`, the law names, route and harness are the only words. A line written before the harness and the peak were
 * recorded reads them back as none. The optional digest identifies the hook sources shared by both checkouts.
 * `EditRecord.FromJson` is one line as JSON text, as it is appended and read back.
 *
 * @see {@link EditRecord.Encoded} for fields such as `v` and `at`
 * @category models
 */
export class EditRecord extends S.Opaque<EditRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    v: S.Literal(1).pipe(S.annotateKey({ description: "The line's version" })),
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the call began" })),
    // literal-case: typed on the command line (`beep hook edit`), so a later hook can share the file
    hook: S.Literal("edit").pipe(S.annotateKey({ description: "The hook that wrote the line" })),
    observationHash: Sha256Hex.pipe(
      S.annotateKey({ description: "Digest of a random batch token from the shell observer, absent for native edits" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    sessionHash: Sha256Hex.pipe(
      S.annotateKey({ description: "Clone and harness scoped hash of the session, absent for unidentified callers" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    hookRevision: S.String.check(S.isPattern(/^[0-9a-f]{40}$/)).pipe(
      S.annotateKey({ description: "Git HEAD of the checkout supplying the edit program" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    hookRoute: LiteralKit(["Shared", "Local", "Relayed"]).pipe(
      S.annotateKey({ description: "Where the edit was judged, absent on older records" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    hookDigest: Sha256Hex.pipe(
      S.annotateKey({ description: "Digest of the hook's sources, absent for older or mixed calls" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ending: EditEnding.pipe(
      S.annotateKey({ description: "The edited file's ending; none when no file was read" }),
      S.OptionFromOptionalKey
    ),
    skipReason: LiteralKit([
      "InvalidPayload",
      "UnsupportedEnding",
      "MissingFile",
      "NoCheckout",
      "ChangedUnder",
      "TimedOut",
      "TooLarge",
      "Template",
      "Unreadable",
      "ForeignCheckout",
      "PythonUnavailable",
      "AmbiguousHeader"
    ]).pipe(
      S.annotateKey({ description: "Why no verdict was reached, absent for earlier records and completed checks" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    outcome: EditOutcome.pipe(S.annotateKey({ description: "How the call ended" })),
    ...fixStage,
    ...fixLeft,
    laws: S.Array(LawCount).pipe(
      S.annotateKey({ description: "Each law that fixed or refused something, with its counts" })
    ),
    diagnostic: S.Struct({
      written: S.DateTimeUtcFromString.pipe(
        S.annotateKey({ description: "When the post-edit payload arrived, shared by files in a batch" })
      ),
      delivered: S.DateTimeUtcFromString.pipe(
        S.annotateKey({ description: "When the hook emitted its reply for the batch" })
      ),
      first: S.NonEmptyString.pipe(
        S.annotateKey({
          description: "First law in reply order to name a mistake and a correction, absent for generic refusals"
        }),
        S.OptionFromOptionalKey
      )
    }).pipe(
      S.annotateKey({ description: "Delivery of a complete refusal to the harness, absent when unconfirmed" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ms: EditTimes.pipe(S.annotateKey({ description: "How long the call took" })),
    programBuilt: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether a TypeScript program was built for this file's schema advice, only on lines of hook versions that gave it"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    harness: PressureHarness.pipe(
      S.annotateKey({
        description: "The harness that ran the call, absent for an empty or unknown name"
      }),
      S.OptionFromOptionalKey
    ),
    fileBytes: PeakBytes.pipe(
      S.annotateKey({ description: "Original bytes of this file, absent when unread or on older lines" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    typeServer: S.String.check(S.isUUID()).pipe(
      S.annotateKey({ description: "The shared checker that answered this edit, absent without a verdict" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    startRss: PeakBytes.pipe(
      S.annotateKey({ description: "Resident bytes on entry to the hook, shared by files in a batch" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    peak: PeakBytes.pipe(
      S.annotateKey({ description: "The call's peak memory; none when it was not measured" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("EditRecord", { description: "One line of the edit hook's record" }))
) {
  static readonly FromJson = S.fromJsonString(EditRecord).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      decodeOption: S.decodeOption(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace EditRecord {
  /**
   * `EditRecord` as it is written.
   *
   * @see {@link EditRecord} for the schema that checks fields such as `v` and `at`
   * @category models
   */
  export interface Encoded {
    readonly v: 1
    readonly at: string
    readonly hook: "edit"
    readonly observationHash?: Sha256Hex.Encoded
    readonly sessionHash?: Sha256Hex.Encoded
    readonly hookRevision?: string
    readonly hookRoute?: "Shared" | "Local" | "Relayed"
    readonly hookDigest?: Sha256Hex.Encoded
    readonly ending?: EditEnding.Encoded
    readonly skipReason?:
      | "InvalidPayload"
      | "UnsupportedEnding"
      | "MissingFile"
      | "NoCheckout"
      | "ChangedUnder"
      | "TimedOut"
      | "TooLarge"
      | "Template"
      | "Unreadable"
      | "ForeignCheckout"
      | "PythonUnavailable"
      | "AmbiguousHeader"
    readonly outcome: EditOutcome.Encoded
    readonly fixEnd: FixStageEnd.Encoded
    readonly passes: number
    readonly deferred: number
    readonly failed: ReadonlyArray<string>
    readonly laws: ReadonlyArray<LawCount.Encoded>
    readonly diagnostic?: { readonly written: string; readonly delivered: string; readonly first?: string }
    readonly ms: EditTimes.Encoded
    readonly programBuilt?: boolean
    readonly harness?: PressureHarness.Encoded
    readonly fileBytes?: number
    readonly typeServer?: string
    readonly startRss?: number
    readonly peak?: number
  }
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
 * import * as ByteSize from "effect/ByteSize"
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 *
 * import { EditDone, LawFixed, editNotice } from "./EditOnce.schema.ts"
 *
 * const done = EditDone.make({
 *   fileBytes: ByteSize.bytes(42),
 *   written: "Written",
 *   formatted: true,
 *   fixEnd: "Settled",
 *   passes: 2,
 *   fixed: [LawFixed.make({ law: "hazards", places: 1 })],
 *   repaired: [],
 *   deferred: 0,
 *   failed: [],
 *   fixMs: 12,
 *   formatMs: 80
 * })
 * const notice = O.getOrElse(editNotice(done), () => "")
 * Str.includes("it applied the safe fixes of hazards (1 place) and formatted it.")(notice) // => true
 * Str.includes("The file on disk now differs from what you wrote, so read it before your next edit.")(notice) // => true
 * ```
 *
 * @category formatting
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
 * import * as A from "effect/Array"
 *
 * import { LawFixed, LawRefused, lawCountsOf } from "./EditOnce.schema.ts"
 *
 * const counts = lawCountsOf({
 *   fixed: [LawFixed.make({ law: "hazards", places: 2 })],
 *   refused: [LawRefused.make({ law: "shapes", useful: true, lines: 3 })]
 * })
 * A.map(counts, ({ law, fixed, refusedLines }) => [law, fixed, refusedLines])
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
