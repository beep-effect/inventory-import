/**
 * Where one upload stands, as the screen shows it: the states between choosing a file and its review, and how far
 * along each is. The one thing a reader must not break: an upload is not an import. Its rows are kept apart until
 * every piece has arrived and been checked, and only then become an import, whole, in one step.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../internal/identity.ts"
import { RefusedWorkbook } from "./values/RefusedWorkbook.value.ts"
import { RowEstimate } from "./values/RowEstimate.value.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/**
 * Where one upload stands, as the screen shows it
 *
 * @see {@link State.Encoded} for the input alternatives including `Idle.Encoded` and `Reading.Encoded`
 * @category models
 */
export const State = S.TaggedUnion({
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
  Refused: {
    problem: FileProblem,
    workbook: S.OptionFromNullOr(RefusedWorkbook).annotateKey({
      description: "The workbook, where another of its sheets can be read instead"
    })
  },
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
}).pipe($I.annotate("UploadState", { description: "Where one upload stands, as the screen shows it" }))
export type State = typeof State.Type
export declare namespace State {
  /**
   * No file is being uploaded.
   *
   * @category models
   */
  export type Idle = Extract<State, { readonly _tag: "Idle" }>
  /**
   * The idle case has no progress or failure to encode.
   *
   * @category models
   */
  export namespace Idle {
    /**
     * The idle tag alone identifies an upload with no file.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Idle"
    }
  }
  /**
   * The reader is counting rows before they can be staged.
   *
   * @category models
   */
  export type Reading = Extract<State, { readonly _tag: "Reading" }>
  /**
   * The reading case records the filename, rows read and current estimate.
   *
   * @category models
   */
  export namespace Reading {
    /**
     * The encoded reading progress carries the observed count and its estimate.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Reading"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  /**
   * The server is receiving pieces of the chosen file.
   *
   * @category models
   */
  export type Saving = Extract<State, { readonly _tag: "Saving" }>
  /**
   * The saving case records the staging ID, acknowledged count and total.
   *
   * @category models
   */
  export namespace Saving {
    /**
     * The encoded saving progress identifies the upload and both row counts.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Saving"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  /**
   * The server has all the pieces and is preparing the review.
   *
   * @category models
   */
  export type Preparing = Extract<State, { readonly _tag: "Preparing" }>
  /**
   * The preparing case identifies the completed upload and its row count.
   *
   * @category models
   */
  export namespace Preparing {
    /**
     * The encoded preparation state carries the file, upload ID and total.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Preparing"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  /**
   * The reader is stopping and any staged rows are being discarded.
   *
   * @category models
   */
  export type Cancelling = Extract<State, { readonly _tag: "Cancelling" }>
  /**
   * The cancellation case identifies the file and any upload already started.
   *
   * @category models
   */
  export namespace Cancelling {
    /**
     * The encoded cancellation state uses null until the server has assigned an upload ID.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Cancelling"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  /**
   * A problem with the file prevents this upload.
   *
   * @category models
   */
  export type Refused = Extract<State, { readonly _tag: "Refused" }>
  /**
   * The refusal case carries the reader or server’s explanation.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The encoded refusal preserves the file problem and its suggested remedy.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
      readonly workbook: RefusedWorkbook.Encoded | null
    }
  }
  /**
   * A newer deployment replaced code the file reader needed.
   *
   * @category models
   */
  export type Outdated = Extract<State, { readonly _tag: "Outdated" }>
  /**
   * The outdated case identifies the file to continue after reload.
   *
   * @category models
   */
  export namespace Outdated {
    /**
     * The encoded outdated state keeps the name of the file to retry.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  /**
   * Reading the file or saving its rows failed.
   *
   * @category models
   */
  export type Failed = Extract<State, { readonly _tag: "Failed" }>
  /**
   * The failure case carries the filename, failed step and message for the person.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The encoded failure preserves the step that failed and the reported message.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly fileName: string
      readonly step: UploadFailureStep.Encoded
      readonly message: string
    }
  }
  /**
   * All encoded forms of upload progress or its outcome.
   *
   * @see {@link State} for the schema that distinguishes the cases including `Idle.Encoded` and `Reading.Encoded`
   * @category models
   */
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
 * An event reported by the upload reader, its requests or the person using the upload screen
 *
 * @see {@link Message.Encoded} for the input alternatives including `Started.Encoded` and `ReadProgress.Encoded`
 * @category models
 */
export const Message = S.TaggedUnion({
  Started: { fileName: S.String },
  ReadProgress: { fileName: S.String, rowsRead: State.cases.Reading.fields.rowsRead, rows: RowEstimate },
  SavingStarted: { fileName: S.String, uploadId: ImportId, rows: State.cases.Saving.fields.rows },
  PieceSaved: {
    fileName: S.String,
    uploadId: ImportId,
    rowsSaved: State.cases.Saving.fields.rowsSaved,
    rows: State.cases.Saving.fields.rows
  },
  LastSent: { fileName: S.String, uploadId: ImportId, rows: State.cases.Preparing.fields.rows },
  CancelPressed: { fileName: S.String, uploadId: State.cases.Cancelling.fields.uploadId },
  Refused: State.cases.Refused.fields,
  Outdated: { fileName: S.String },
  Failed: { fileName: S.String, step: UploadFailureStep, message: S.String },
  Ended: {},
  Dismissed: {}
}).pipe(
  $I.annotate("UploadMessage", {
    description: "An event reported by the upload reader, its requests or the person using the upload screen"
  })
)
export type Message = typeof Message.Type
export declare namespace Message {
  /**
   * The person chose a file and reading is starting.
   *
   * @category models
   */
  export type Started = Extract<Message, { readonly _tag: "Started" }>
  /**
   * The start event identifies the chosen file.
   *
   * @category models
   */
  export namespace Started {
    /**
     * The encoded start event carries the filename before any rows have been read.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Started"
      readonly fileName: string
    }
  }
  /**
   * The reader reported a new count or estimate.
   *
   * @category models
   */
  export type ReadProgress = Extract<Message, { readonly _tag: "ReadProgress" }>
  /**
   * The progress event carries the count observed and the current estimate.
   *
   * @category models
   */
  export namespace ReadProgress {
    /**
     * The encoded progress event preserves the reader’s estimate alongside the count.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReadProgress"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  /**
   * The server accepted the upload for staging.
   *
   * @category models
   */
  export type SavingStarted = Extract<Message, { readonly _tag: "SavingStarted" }>
  /**
   * The staging-start event identifies the upload and expected row count.
   *
   * @category models
   */
  export namespace SavingStarted {
    /**
     * The encoded staging-start event names the file, server upload ID and total.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SavingStarted"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  /**
   * The server acknowledged another piece of the upload.
   *
   * @category models
   */
  export type PieceSaved = Extract<Message, { readonly _tag: "PieceSaved" }>
  /**
   * The acknowledgement carries the cumulative number of rows saved.
   *
   * @category models
   */
  export namespace PieceSaved {
    /**
     * The encoded acknowledgement keeps both the saved count and the expected total.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PieceSaved"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  /**
   * All pieces arrived and preparation of the review can begin.
   *
   * @category models
   */
  export type LastSent = Extract<Message, { readonly _tag: "LastSent" }>
  /**
   * The final-piece event identifies the upload whose rows are ready.
   *
   * @category models
   */
  export namespace LastSent {
    /**
     * The encoded final-piece event carries the file, upload ID and row count.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LastSent"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  /**
   * The person asked to stop the upload.
   *
   * @category models
   */
  export type CancelPressed = Extract<Message, { readonly _tag: "CancelPressed" }>
  /**
   * The cancellation request identifies the file and any staging upload.
   *
   * @category models
   */
  export namespace CancelPressed {
    /**
     * The encoded cancellation request uses null when staging has not started.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CancelPressed"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  /**
   * The reader or server reported a problem with the file.
   *
   * @category models
   */
  export type Refused = Extract<Message, { readonly _tag: "Refused" }>
  /**
   * The refusal event carries the file problem shown to the person.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The encoded refusal event preserves the reason and suggested next action.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
      readonly workbook: RefusedWorkbook.Encoded | null
    }
  }
  /**
   * The reader could not load code from this deployment.
   *
   * @category models
   */
  export type Outdated = Extract<Message, { readonly _tag: "Outdated" }>
  /**
   * The outdated event names the file to retain for another attempt.
   *
   * @category models
   */
  export namespace Outdated {
    /**
     * The encoded outdated event carries the filename needed after reload.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  /**
   * A read or save failed with a message for the person.
   *
   * @category models
   */
  export type Failed = Extract<Message, { readonly _tag: "Failed" }>
  /**
   * The failure event identifies the file, failed step and message.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The encoded failure event carries the step and the original explanation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly fileName: string
      readonly step: UploadFailureStep.Encoded
      readonly message: string
    }
  }
  /**
   * The upload run finished or its owner left the organization.
   *
   * @category models
   */
  export type Ended = Extract<Message, { readonly _tag: "Ended" }>
  /**
   * The end event clears the local upload state.
   *
   * @category models
   */
  export namespace Ended {
    /**
     * The encoded end event requires only its tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ended"
    }
  }
  /**
   * The person dismissed the upload status.
   *
   * @category models
   */
  export type Dismissed = Extract<Message, { readonly _tag: "Dismissed" }>
  /**
   * The dismissal event clears the status the person has finished reading.
   *
   * @category models
   */
  export namespace Dismissed {
    /**
     * The encoded dismissal event requires only its tag.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Dismissed"
    }
  }
  /**
   * All encoded events that can change the local upload.
   *
   * @see {@link Message} for the schema that distinguishes the cases including `Started.Encoded` and `ReadProgress.Encoded`
   * @category models
   */
  export type Encoded =
    | Started.Encoded
    | ReadProgress.Encoded
    | SavingStarted.Encoded
    | PieceSaved.Encoded
    | LastSent.Encoded
    | CancelPressed.Encoded
    | Refused.Encoded
    | Outdated.Encoded
    | Failed.Encoded
    | Ended.Encoded
    | Dismissed.Encoded
}

/**
 * Work that follows publication of an upload state
 *
 * @see {@link Intent.Encoded} for the input alternatives `MarkLast.Encoded` and `PrefetchReview.Encoded`
 * @category models
 */
export const Intent = S.TaggedUnion({
  MarkLast: {},
  PrefetchReview: {}
}).pipe($I.annotate("UploadIntent", { description: "Work that follows publication of an upload state" }))
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /**
   * The runner must mark the live upload as past its last cancellable request.
   *
   * @category models
   */
  export type MarkLast = Extract<Intent, { readonly _tag: "MarkLast" }>
  /**
   * The marker applies to the current live upload.
   *
   * @category models
   */
  export namespace MarkLast {
    /**
     * The encoded marker carries no upload data.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MarkLast"
    }
  }
  /**
   * The runner should start loading the review screen during saving.
   *
   * @category models
   */
  export type PrefetchReview = Extract<Intent, { readonly _tag: "PrefetchReview" }>
  /**
   * The prefetch intent requests review code after saving progress has been published.
   *
   * @category models
   */
  export namespace PrefetchReview {
    /**
     * The encoded prefetch request carries no file or row data.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PrefetchReview"
    }
  }
  /**
   * All encoded requests for work produced by an upload transition.
   *
   * @see {@link Intent} for the schema that distinguishes the cases `MarkLast.Encoded` and `PrefetchReview.Encoded`
   * @category models
   */
  export type Encoded = MarkLast.Encoded | PrefetchReview.Encoded
}

/**
 * Before anyone chooses a file, nothing is uploading.
 *
 * @category constants
 */
export const initial = State.cases.Idle.make({})

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

/**
 * The upload facts in a message determine the next screen and the work to run once it is published.
 *
 * @category combinators
 */
export const update: {
  /**
   * Data-last: supply the event to apply in a pipe.
   *
   * **Example** (Starting a chosen file in a pipe)
   *
   * ```ts
   * import { strict as assert } from "node:assert"
   * import { pipe } from "effect/Function"
   * import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
   *
   * const started = UploadState.Message.cases.Started.make({ fileName: "items.csv" })
   * const next = pipe(UploadState.initial, UploadState.update(started))
   * assert.equal(next.state._tag, "Reading")
   * assert.deepEqual(next.intents, [])
   * ```
   */
  (message: Message): (state: State) => Stepped
  /**
   * Data-first: supply the current upload state and the event together.
   *
   * **Example** (Dismissing a finished upload)
   *
   * ```ts
   * import { strict as assert } from "node:assert"
   * import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
   *
   * const dismissed = UploadState.Message.cases.Dismissed.make({})
   * const next = UploadState.update(UploadState.initial, dismissed)
   * assert.equal(next.state._tag, "Idle")
   * assert.deepEqual(next.intents, [])
   * ```
   */
  (state: State, message: Message): Stepped
} = dual(2, (_state: State, message: Message): Stepped =>
  Message.match(message, {
    Started: ({ fileName }) => ({
      state: State.cases.Reading.make({ fileName, rowsRead: 0, rows: RowEstimate.cases.Unknown.make({}) }),
      intents: []
    }),
    ReadProgress: ({ fileName, rowsRead, rows }) => ({
      state: State.cases.Reading.make({ fileName, rowsRead, rows }),
      intents: []
    }),
    SavingStarted: ({ fileName, uploadId, rows }) => ({
      state: State.cases.Saving.make({ fileName, uploadId, rowsSaved: 0, rows }),
      intents: [Intent.cases.PrefetchReview.make({})]
    }),
    PieceSaved: ({ fileName, uploadId, rowsSaved, rows }) => ({
      state: State.cases.Saving.make({ fileName, uploadId, rowsSaved, rows }),
      intents: [Intent.cases.PrefetchReview.make({})]
    }),
    LastSent: ({ fileName, uploadId, rows }) => ({
      state: State.cases.Preparing.make({ fileName, uploadId, rows }),
      intents: [Intent.cases.MarkLast.make({})]
    }),
    CancelPressed: ({ fileName, uploadId }) => ({
      state: State.cases.Cancelling.make({ fileName, uploadId }),
      intents: [Intent.cases.MarkLast.make({})]
    }),
    Refused: ({ problem, workbook }) => ({ state: State.cases.Refused.make({ problem, workbook }), intents: [] }),
    Outdated: ({ fileName }) => ({ state: State.cases.Outdated.make({ fileName }), intents: [] }),
    Failed: ({ fileName, step, message }) => ({
      state: State.cases.Failed.make({ fileName, step, message }),
      intents: []
    }),
    Ended: () => ({ state: initial, intents: [] }),
    Dismissed: () => ({ state: initial, intents: [] })
  })
)

/**
 * True while Cancel still stops something: the file is being read or its rows saved.
 *
 * @category predicates
 */
export const isStoppable = State.isAnyOf(["Reading", "Saving"])

/**
 * True from the moment a file is chosen until its upload has ended: arrived, cancelled, failed, refused or outdated.
 *
 * @category predicates
 */
export const isBusy = (state: State): boolean => !State.isAnyOf(["Idle", "Failed", "Refused", "Outdated"])(state)

/**
 * True while a refused workbook waits for the person to pick another of its sheets.
 *
 * @category predicates
 */
export const asksSheet = (state: State): boolean => State.guards.Refused(state) && O.isSome(state.workbook)
