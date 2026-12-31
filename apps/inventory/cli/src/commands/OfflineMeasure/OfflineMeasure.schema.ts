/**
 * What the measuring command writes down, and what it and its page say to each other. A record holds counts, sizes,
 * times and states only: never a cell, a file name or the name of the machine.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../../src/internal/identity.ts"

const took = S.DurationFromMillis.pipe(S.annotateKey({ description: "How long it took" }))

/**
 * What the command asks of the measuring page
 *
 * **Details**
 *
 * `Choose` is the app's own path from a chosen file to a saved draft, so it keeps the file and reads it again. `Keep`
 * reads a file and saves it with the worker alone. `Open` starts the database worker and reads the saved draft.
 *
 * @see {@link Ask.Encoded} for the message handed to the page
 * @category models
 */
export const Ask = S.TaggedUnion({
  Enroll: { feed: S.Boolean.annotateKey({ description: "Whether the page offers the inventory feed" }) },
  Open: {},
  Choose: {},
  Keep: {},
  Edit: { nth: S.Natural.annotateKey({ description: "Which data row to edit, from 0" }) },
  Look: {},
  Compare: { sku: S.NonEmptyString.annotateKey({ description: "The key to look up in the copied inventory" }) }
}).pipe(
  $I.annotate("Ask", { description: "What the command asks of the measuring page" }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
export type Ask = typeof Ask.Type
export declare namespace Ask {
  /**
   * The message handed to the page.
   *
   * @see {@link Ask} for the schema that checks it
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Enroll"; readonly feed: boolean }
    | { readonly _tag: "Open" | "Choose" | "Keep" | "Look" }
    | { readonly _tag: "Edit"; readonly nth: number }
    | { readonly _tag: "Compare"; readonly sku: string }
}

const percent = (description: string) => S.Finite.annotateKey({ description: `${description}, in percent` })

const lasted = (description: string) =>
  S.OptionFromOptionalKey(S.DurationFromMillis.annotateKey({ description })).pipe(
    S.withConstructorDefault(Effect.succeedNone)
  )

const count = (description: string) =>
  S.OptionFromOptionalKey(S.Natural.annotateKey({ description })).pipe(S.withConstructorDefault(Effect.succeedNone))

/**
 * What the page saw while it did what was asked
 *
 * @see {@link Seen.Encoded} for the fields as they are written
 * @category models
 */
export class Seen extends S.Opaque<Seen, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: count("Data rows read or reviewed"),
    ready: count("Rows the review calls Ready"),
    revision: count("The draft's revision in the worker's answer"),
    pending: count("Edits held in the worker's answer"),
    copied: count("Items the verified copy holds, none while it is not verified"),
    asks: count("Requests the tab sent to the worker. More than expected means that it gave up on one and asked again"),
    waited: lasted("The longest wait for one answer. A tab gives up after three minutes"),
    reading: lasted("From the choice of the file to the request to save it"),
    drawing: lasted("From the worker's last answer to its words on screen, the review included"),
    elsewhere: lasted("Until the other open tab showed it too"),
    missed: S.OptionFromOptionalKey(
      S.String.annotateKey({ description: "Why something beside the act itself could not be read" })
    ).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("Seen", { description: "What the page saw while it did what was asked" }))
) {}
export declare namespace Seen {
  /**
   * The fields as they are written, each left out where it does not apply.
   *
   * @see {@link Seen} for the schema that checks the counts
   * @category models
   */
  export interface Encoded {
    readonly rows?: number
    readonly ready?: number
    readonly revision?: number
    readonly pending?: number
    readonly copied?: number
    readonly asks?: number
    readonly waited?: number
    readonly reading?: number
    readonly drawing?: number
    readonly elsewhere?: number
    readonly missed?: string
  }
}

/**
 * How one thing asked of the page ended
 *
 * @see {@link Outcome.Encoded} for the answer as the page sends it
 * @category models
 */
export const Outcome = S.TaggedUnion({
  Done: { took, seen: Seen },
  Refused: { took, why: S.String.annotateKey({ description: "The refusal's own word, or what the browser said" }) }
}).pipe(
  $I.annotate("Outcome", { description: "How one thing asked of the page ended" }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  /**
   * The answer as the page sends it, with times in milliseconds.
   *
   * @see {@link Outcome} for the schema that checks it
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Done"; readonly took: number; readonly seen: Seen.Encoded }
    | { readonly _tag: "Refused"; readonly took: number; readonly why: string }
}

/**
 * The phases of a reading, in the order they run
 *
 * **Details**
 *
 * `Choose` is one act on the page, so its reading, its save and its first review have times of their own but one peak.
 * `Upgrade` opens work that the version before saved. `EditAcross` and `ChooseAcross` act in a tab that has to ask
 * another tab's worker.
 *
 * @see {@link Phase.Encoded} for the words
 * @category models
 */
export const Phase = LiteralKit([
  "Choose",
  "Compare",
  "FirstEdit",
  "NineMoreEdits",
  "Upgrade",
  "Reopen",
  "SecondTab",
  "EditAcross",
  "ChooseAcross"
]).pipe($I.annotate("Phase", { description: "The phases of a reading, in the order they run" }))
export type Phase = typeof Phase.Type
export declare namespace Phase {
  /**
   * The word itself, as it is written.
   *
   * @see {@link Phase} for the order of the phases
   * @category models
   */
  export type Encoded = Phase
}

/**
 * One phase of a reading
 *
 * **Details**
 *
 * `peak` is the largest renderer process's highest resident memory since the phase began, from the Linux process
 * list. It is missing when the renderer was gone. A phase that did not end well is a result like any other.
 *
 * @see {@link Measured.Encoded} for the phase as it is written
 * @category models
 */
export class Measured extends S.Opaque<Measured, { readonly brand: unique symbol }>()(
  S.Struct({
    phase: Phase,
    outcome: Outcome,
    peak: S.OptionFromOptionalKey(
      S.ByteSizeFromNumber.annotateKey({ description: "The largest renderer's peak memory in the phase" })
    ),
    stored: S.OptionFromOptionalKey(
      S.ByteSizeFromNumber.annotateKey({ description: "What the browser says the origin stores after the phase" })
    )
  }).pipe($I.annotate("Measured", { description: "One phase of a reading" }))
) {}
export declare namespace Measured {
  /**
   * The phase as it is written, with sizes in bytes.
   *
   * @see {@link Measured} for the schema that checks it
   * @category models
   */
  export interface Encoded {
    readonly phase: Phase.Encoded
    readonly outcome: Outcome.Encoded
    readonly peak?: number
    readonly stored?: number
  }
}

/**
 * Where and on what a record was taken
 *
 * @see {@link Conditions.Encoded} for the fields as they are written
 * @category models
 */
export class Conditions extends S.Opaque<Conditions, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.annotateKey({ description: "The commit checked out" }),
    changed: S.Boolean.annotateKey({ description: "Whether tracked files differed from that commit" }),
    browser: S.String.annotateKey({ description: "The browser and its version" }),
    system: S.String.annotateKey({ description: "The operating system's kind and release, never the machine's name" }),
    processors: S.Natural.annotateKey({ description: "Logical processors" }),
    memory: S.ByteSizeFromNumber.annotateKey({ description: "The machine's memory" }),
    spare: S.ByteSizeFromNumber.annotateKey({ description: "Memory available just before the run" }),
    spareAfter: S.ByteSizeFromNumber.annotateKey({ description: "Memory available just after the run" }),
    pressure: percent("Time some program waited for memory, in the ten seconds before the run"),
    pressureAfter: percent("Time some program waited for memory, in the last ten seconds of the run"),
    waited: percent("Time some program waited for memory, over the whole run"),
    load: S.Finite.annotateKey({ description: "The one-minute load average before the run" }),
    method: S.String.annotateKey({ description: "How memory and stored bytes were read, and where that holds" })
  }).pipe($I.annotate("Conditions", { description: "Where and on what a record was taken" }))
) {}
export declare namespace Conditions {
  /**
   * The fields as they are written, with sizes in bytes.
   *
   * @see {@link Conditions} for the schema that checks them
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly changed: boolean
    readonly browser: string
    readonly system: string
    readonly processors: number
    readonly memory: number
    readonly spare: number
    readonly spareAfter: number
    readonly pressure: number
    readonly pressureAfter: number
    readonly waited: number
    readonly load: number
    readonly method: string
  }
}

/**
 * The kinds of file the reader takes
 *
 * @see {@link MeasuredKind.Encoded} for the words
 * @category models
 */
export const MeasuredKind = LiteralKit(["Csv", "Workbook"]).pipe(
  $I.annotate("MeasuredKind", { description: "The kinds of file the reader takes" })
)
export type MeasuredKind = typeof MeasuredKind.Type
export declare namespace MeasuredKind {
  /**
   * The word itself, as it is written.
   *
   * @see {@link MeasuredKind} for the check of the word
   * @category models
   */
  export type Encoded = MeasuredKind
}

/**
 * One file taken through the app's own offline page
 *
 * @see {@link FileReading.Encoded} for the record as it is printed
 * @category models
 */
export class FileReading extends S.Opaque<FileReading, { readonly brand: unique symbol }>()(
  S.Struct({
    record: S.tag("FileReading"),
    kind: MeasuredKind,
    rows: S.Natural.annotateKey({ description: "Data rows written to the file" }),
    columns: S.Natural.annotateKey({ description: "Columns written to the file" }),
    filled: S.Boolean.annotateKey({ description: "Whether the columns past the eighth hold a value in every row" }),
    items: S.Natural.annotateKey({ description: "Items in the copied inventory. With 0 there is no feed" }),
    size: S.ByteSizeFromNumber.annotateKey({ description: "The file's size" }),
    conditions: Conditions,
    phases: S.Array(Measured).annotateKey({ description: "The phases reached, in order. None after one that failed" }),
    stopped: S.OptionFromOptionalKey(
      S.String.annotateKey({ description: "What ended the run before its last phase, when it was not a refusal" })
    )
  }).pipe($I.annotate("FileReading", { description: "One file taken through the app's own offline page" }))
) {
  static readonly Json = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema), decodeEffect: S.decodeEffect(schema) }))
  )
}
export declare namespace FileReading {
  /**
   * The record as it is printed.
   *
   * @see {@link FileReading} for the schema that checks it
   * @category models
   */
  export interface Encoded {
    readonly record: "FileReading"
    readonly kind: MeasuredKind.Encoded
    readonly rows: number
    readonly columns: number
    readonly filled: boolean
    readonly items: number
    readonly size: number
    readonly conditions: Conditions.Encoded
    readonly phases: ReadonlyArray<Measured.Encoded>
    readonly stopped?: string
  }
}

/**
 * One thing tried while the browser's storage was limited
 *
 * @see {@link Attempt.Encoded} for the attempt as it is written
 * @category models
 */
export class Attempt extends S.Opaque<Attempt, { readonly brand: unique symbol }>()(
  S.Struct({
    tried: S.String.annotateKey({ description: "What was tried" }),
    limit: S.OptionFromOptionalKey(
      S.ByteSizeFromNumber.annotateKey({
        description: "The origin's limit at that moment, none when it was not lowered"
      })
    ),
    before: S.ByteSizeFromNumber.annotateKey({ description: "Stored bytes before it" }),
    after: S.ByteSizeFromNumber.annotateKey({ description: "Stored bytes after it" }),
    outcome: Outcome,
    aborted: S.Array(S.String.annotateKey({ description: "The browser's name for the error" })).annotateKey({
      description:
        "Why IndexedDB ended the worker's transactions since the attempt before, the feed's too, each reason once"
    })
  }).pipe($I.annotate("Attempt", { description: "One thing tried while the browser's storage was limited" }))
) {}
export declare namespace Attempt {
  /**
   * The attempt as it is written, with sizes in bytes.
   *
   * @see {@link Attempt} for the schema that checks it
   * @category models
   */
  export interface Encoded {
    readonly tried: string
    readonly limit?: number
    readonly before: number
    readonly after: number
    readonly outcome: Outcome.Encoded
    readonly aborted: ReadonlyArray<string>
  }
}

/**
 * What saving, reading and reloading did when storage was full
 *
 * @see {@link SpaceReading.Encoded} for the record as it is printed
 * @category models
 */
export class SpaceReading extends S.Opaque<SpaceReading, { readonly brand: unique symbol }>()(
  S.Struct({
    record: S.tag("SpaceReading"),
    items: S.Natural.annotateKey({ description: "Items in the copied inventory" }),
    rows: count("Rows of the file first saved on the full disk, none when the clean sample was edited"),
    conditions: Conditions,
    attempts: S.Array(Attempt).annotateKey({ description: "What was tried, in order" })
  }).pipe(
    $I.annotate("SpaceReading", {
      description: "What saving, reading and reloading did when storage was full"
    })
  )
) {
  static readonly encodeJson = S.encodeEffect(S.fromJsonString(this))
}
export declare namespace SpaceReading {
  /**
   * The record as it is printed.
   *
   * @see {@link SpaceReading} for the schema that checks it
   * @category models
   */
  export interface Encoded {
    readonly record: "SpaceReading"
    readonly items: number
    readonly rows?: number
    readonly conditions: Conditions.Encoded
    readonly attempts: ReadonlyArray<Attempt.Encoded>
  }
}
