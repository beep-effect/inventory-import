/**
 * Where one upload stands, as the screen shows it: the states between choosing a file and its review, and how far
 * along each is. The one thing a reader must not break: an upload is not an import. Its rows are kept apart until
 * every piece has arrived and been checked, and only then become an import, whole, in one step.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import type { ReaderProgress } from "../Reading/values/ReaderProgress.value.ts"

/** What is known of how many rows a file has while it is read. */
export const RowEstimateKind = LiteralKit(["Unknown", "About", "Counted"]).annotate({
  description: "Nothing yet, an estimate, or a count"
})
export type RowEstimateKind = typeof RowEstimateKind.Type
export declare namespace RowEstimateKind {
  export type Encoded = "Unknown" | "About" | "Counted"
}

export class RowsUnknown extends S.Opaque<RowsUnknown, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Unknown") }).annotate({
    description: "Nobody can say yet: a workbook that is still being opened"
  })
) {}
export declare namespace RowsUnknown {
  export interface Encoded {
    readonly kind: "Unknown"
  }
}

export class RowsAbout extends S.Opaque<RowsAbout, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("About"),
    n: S.Int.annotateKey({ description: "The estimate, worked out from how much of a CSV has been read" })
  }).annotate({ description: 'An estimate: the screen says "about"' })
) {}
export declare namespace RowsAbout {
  export interface Encoded {
    readonly kind: "About"
    readonly n: number
  }
}

export class RowsCounted extends S.Opaque<RowsCounted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Counted"),
    n: S.Int.annotateKey({ description: "The count: a workbook once it is open, a CSV once all of it is read" })
  }).annotate({ description: "A count" })
) {}
export declare namespace RowsCounted {
  export interface Encoded {
    readonly kind: "Counted"
    readonly n: number
  }
}

/** How many rows a file has, as far as it is known: not yet, about so many, or exactly so many. */
export const RowEstimate = RowEstimateKind.mapMembers(() => Tuple.make(RowsUnknown, RowsAbout, RowsCounted)).pipe(
  S.annotate({ description: "How many rows a file has, as far as it is known" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `RowEstimate`. */
export type RowEstimate = typeof RowEstimate.Type
export declare namespace RowEstimate {
  export type Encoded = RowsUnknown.Encoded | RowsAbout.Encoded | RowsCounted.Encoded
}

/**
 * The estimate a reader's progress says. The reader reports null on the wire while the total is unknown; receipt decodes it to an Option before this fold.
 *
 * @example rowsOf({ rowsAbout: O.some(49600), exact: false }) // { kind: "About", n: 49600 }
 */
export const rowsOf = (progress: Pick<ReaderProgress, "rowsAbout" | "exact">): RowEstimate =>
  O.match(progress.rowsAbout, {
    onNone: () => RowEstimate.cases.Unknown.make({}),
    onSome: (n) => (progress.exact ? RowEstimate.cases.Counted.make({ n }) : RowEstimate.cases.About.make({ n }))
  })

/** The step where an upload failed. */
export const UploadFailureStep = LiteralKit(["Read", "Save"]).annotate({
  identifier: "UploadFailureStep",
  description: "Reading the file or saving its rows"
})
/** The decoded upload failure step. */
export type UploadFailureStep = typeof UploadFailureStep.Type
export declare namespace UploadFailureStep {
  export type Encoded = "Read" | "Save"
}

/**
 * Where one upload stands, as the screen shows it. Each state carries only what is needed to say so in words and
 * numbers; `progressOf` turns it into a bar.
 */
export const UploadState = S.TaggedUnion({
  /** Nothing chosen, or the last upload finished, failed or was cancelled. */
  Idle: {},
  Reading: {
    fileName: S.String,
    rowsRead: S.Int.annotateKey({ description: "Rows of the file read so far, heading and blank rows included" }),
    rows: RowEstimate
  },
  Saving: {
    fileName: S.String,
    uploadId: ImportId,
    rowsSaved: S.Int.annotateKey({ description: "Rows in the pieces the server has acknowledged, each piece once" }),
    rows: S.Int.annotateKey({ description: "Data rows in the file: what will be staged" })
  },
  /** Every piece arrived; the server is turning the upload into an import and preparing its review. */
  Preparing: { fileName: S.String, uploadId: ImportId, rows: S.Int },
  /** The person pressed Cancel: the reader is stopped and the server is deleting what arrived. */
  Cancelling: { fileName: S.String, uploadId: S.OptionFromNullOr(ImportId) },
  /** The file itself cannot be staged, found by the reader or by the server: what is wrong and what to do. */
  Refused: { problem: FileProblem },
  /**
   * A chunk of the reader's code did not load: the page is older than the server (a deploy). The screen says so with a
   * Reload button, and the chosen file is kept to continue after the reload.
   */
  Outdated: { fileName: S.String },
  /** Something that is not the file stopped it (the network, the server, the browser): the sentence says what to do. */
  Failed: {
    fileName: S.String,
    step: UploadFailureStep.annotateKey({ description: "Reading the file, or saving it" }),
    message: S.String.annotateKey({ description: "What happened and what to do, for the person" })
  }
}).annotate({ description: "Where one upload stands, as the screen shows it" })
/** The decoded value of `UploadState`: where one upload stands, as the screen shows it. */
export type UploadState = typeof UploadState.Type
export declare namespace UploadState {
  export type Idle = Extract<UploadState, { readonly _tag: "Idle" }>
  export namespace Idle {
    export interface Encoded {
      readonly _tag: "Idle"
    }
  }
  export type Reading = Extract<UploadState, { readonly _tag: "Reading" }>
  export namespace Reading {
    export interface Encoded {
      readonly _tag: "Reading"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  export type Saving = Extract<UploadState, { readonly _tag: "Saving" }>
  export namespace Saving {
    export interface Encoded {
      readonly _tag: "Saving"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  export type Preparing = Extract<UploadState, { readonly _tag: "Preparing" }>
  export namespace Preparing {
    export interface Encoded {
      readonly _tag: "Preparing"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  export type Cancelling = Extract<UploadState, { readonly _tag: "Cancelling" }>
  export namespace Cancelling {
    export interface Encoded {
      readonly _tag: "Cancelling"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  export type Refused = Extract<UploadState, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
    }
  }
  export type Outdated = Extract<UploadState, { readonly _tag: "Outdated" }>
  export namespace Outdated {
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  export type Failed = Extract<UploadState, { readonly _tag: "Failed" }>
  export namespace Failed {
    export interface Encoded {
      readonly _tag: "Failed"
      readonly fileName: string
      readonly step: UploadFailureStep.Encoded
      readonly message: string
    }
  }
  export type Encoded =
    | Idle.Encoded
    | Reading.Encoded
    | Saving.Encoded
    | Preparing.Encoded
    | Cancelling.Encoded
    | Refused.Encoded
    | Outdated.Encoded
    | Failed.Encoded
}

/**
 * How far an upload is, for a bar: `done` of `total`, where `total` is None while nobody can know it. `done` never
 * passes `total`: a CSV's estimate is raised to the rows already read, and saved rows are capped at the file's rows.
 *
 * @example progressOf({ state: { _tag: "Reading", fileName: "items.csv", rowsRead: 52000, rows: rowsOf({ rowsAbout: O.some(50000), exact: false }) } })
 * // { done: 52000, total: O.some(52000) }
 */
class UploadProgress extends S.Opaque<UploadProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    done: S.Int.pipe(
      S.annotateKey({ description: "Rows completed in the current step" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    total: S.Option(S.Int).pipe(
      S.annotateKey({ description: "The total, while the reader knows it" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).annotate({ description: "Canonical progress for the upload's bar, including its indeterminate starting state" })
) {}

export const progressOf = (input: { readonly state: UploadState }): UploadProgress =>
  UploadState.matchOrElse(
    input.state,
    {
      Reading: (state) =>
        UploadProgress.make({
          done: Math.max(0, state.rowsRead),
          total: RowEstimate.match(state.rows, {
            Unknown: () => O.none(),
            About: ({ n }) => O.some(Math.max(n, state.rowsRead, 0)),
            Counted: ({ n }) => O.some(Math.max(n, state.rowsRead, 0))
          })
        }),
      Saving: (state) =>
        UploadProgress.make({ done: Math.min(Math.max(0, state.rowsSaved), state.rows), total: O.some(state.rows) }),
      Preparing: (state) => UploadProgress.make({ done: state.rows, total: O.some(state.rows) })
    },
    () => UploadProgress.make({})
  )

/**
 * The file an upload is of, as its state names it; none while nothing is chosen.
 *
 * @example fileNameOf({ _tag: "Preparing", fileName: "items_messy.csv", uploadId, rows: 200 }) // "items_messy.csv"
 */
export const fileNameOf: (state: UploadState) => string = UploadState.match({
  Idle: () => "",
  Refused: (state) => state.problem.fileName,
  Reading: (state) => state.fileName,
  Saving: (state) => state.fileName,
  Preparing: (state) => state.fileName,
  Cancelling: (state) => state.fileName,
  Outdated: (state) => state.fileName,
  Failed: (state) => state.fileName
})

/** True while Cancel still stops something: the file is being read or its rows saved. */
export const isStoppable = UploadState.isAnyOf(["Reading", "Saving"])

/** True from the moment a file is chosen until its upload has ended: arrived, cancelled, failed, refused or outdated. */
export const isBusy = (state: UploadState): boolean =>
  !UploadState.isAnyOf(["Idle", "Failed", "Refused", "Outdated"])(state)
