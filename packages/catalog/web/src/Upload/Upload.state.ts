/**
 * Where one upload stands, as the screen shows it: the states between choosing a file and its review, and how far
 * along each is. The one thing a reader must not break: an upload is not an import. Its rows are kept apart until
 * every piece has arrived and been checked, and only then become an import, whole, in one step.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { RowEstimate } from "./values/RowEstimate.value.ts"
import { UploadFailureStep } from "./values/UploadFailureStep.value.ts"

/**
 * Where one upload stands, as the screen shows it. Each state carries only what is needed to say so in words and
 * numbers; `progressOf` turns it into a bar.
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
/** The decoded value of `State`: where one upload stands, as the screen shows it. */
export type State = typeof State.Type
export declare namespace State {
  /** No file is being uploaded. */
  export type Idle = Extract<State, { readonly _tag: "Idle" }>
  /** The idle case has no progress or failure to encode. */
  export namespace Idle {
    /** The idle tag alone identifies an upload with no file. */
    export interface Encoded {
      readonly _tag: "Idle"
    }
  }
  /** The reader is counting rows before they can be staged. */
  export type Reading = Extract<State, { readonly _tag: "Reading" }>
  /** The reading case records the filename, rows read and current estimate. */
  export namespace Reading {
    /** The encoded reading progress carries the observed count and its estimate. */
    export interface Encoded {
      readonly _tag: "Reading"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  /** The server is receiving pieces of the chosen file. */
  export type Saving = Extract<State, { readonly _tag: "Saving" }>
  /** The saving case records the staging ID, acknowledged count and total. */
  export namespace Saving {
    /** The encoded saving progress identifies the upload and both row counts. */
    export interface Encoded {
      readonly _tag: "Saving"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  /** The server has all the pieces and is preparing the review. */
  export type Preparing = Extract<State, { readonly _tag: "Preparing" }>
  /** The preparing case identifies the completed upload and its row count. */
  export namespace Preparing {
    /** The encoded preparation state carries the file, upload ID and total. */
    export interface Encoded {
      readonly _tag: "Preparing"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  /** The reader is stopping and any staged rows are being discarded. */
  export type Cancelling = Extract<State, { readonly _tag: "Cancelling" }>
  /** The cancellation case identifies the file and any upload already started. */
  export namespace Cancelling {
    /** The encoded cancellation state uses null until the server has assigned an upload ID. */
    export interface Encoded {
      readonly _tag: "Cancelling"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  /** A problem with the file prevents this upload. */
  export type Refused = Extract<State, { readonly _tag: "Refused" }>
  /** The refusal case carries the reader or server’s explanation. */
  export namespace Refused {
    /** The encoded refusal preserves the file problem and its suggested remedy. */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
    }
  }
  /** A newer deployment replaced code the file reader needed. */
  export type Outdated = Extract<State, { readonly _tag: "Outdated" }>
  /** The outdated case identifies the file to continue after reload. */
  export namespace Outdated {
    /** The encoded outdated state keeps the name of the file to retry. */
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  /** Reading the file or saving its rows failed. */
  export type Failed = Extract<State, { readonly _tag: "Failed" }>
  /** The failure case carries the filename, failed step and message for the person. */
  export namespace Failed {
    /** The encoded failure preserves the step that failed and the reported message. */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly fileName: string
      readonly step: UploadFailureStep.Encoded
      readonly message: string
    }
  }
  /** All encoded forms of upload progress or its outcome. */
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

/** Events that advance the local upload or clear its screen. */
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
  Refused: { problem: FileProblem },
  Outdated: { fileName: S.String },
  Failed: { fileName: S.String, step: UploadFailureStep, message: S.String },
  Ended: {},
  Dismissed: {}
}).annotate({
  description: "An event reported by the upload reader, its requests or the person using the upload screen"
})
export type Message = typeof Message.Type
export declare namespace Message {
  /** The person chose a file and reading is starting. */
  export type Started = Extract<Message, { readonly _tag: "Started" }>
  /** The start event identifies the chosen file. */
  export namespace Started {
    /** The encoded start event carries the filename before any rows have been read. */
    export interface Encoded {
      readonly _tag: "Started"
      readonly fileName: string
    }
  }
  /** The reader reported a new count or estimate. */
  export type ReadProgress = Extract<Message, { readonly _tag: "ReadProgress" }>
  /** The progress event carries the count observed and the current estimate. */
  export namespace ReadProgress {
    /** The encoded progress event preserves the reader’s estimate alongside the count. */
    export interface Encoded {
      readonly _tag: "ReadProgress"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  /** The server accepted the upload for staging. */
  export type SavingStarted = Extract<Message, { readonly _tag: "SavingStarted" }>
  /** The staging-start event identifies the upload and expected row count. */
  export namespace SavingStarted {
    /** The encoded staging-start event names the file, server upload ID and total. */
    export interface Encoded {
      readonly _tag: "SavingStarted"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  /** The server acknowledged another piece of the upload. */
  export type PieceSaved = Extract<Message, { readonly _tag: "PieceSaved" }>
  /** The acknowledgement carries the cumulative number of rows saved. */
  export namespace PieceSaved {
    /** The encoded acknowledgement keeps both the saved count and the expected total. */
    export interface Encoded {
      readonly _tag: "PieceSaved"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  /** All pieces arrived and preparation of the review can begin. */
  export type LastSent = Extract<Message, { readonly _tag: "LastSent" }>
  /** The final-piece event identifies the upload whose rows are ready. */
  export namespace LastSent {
    /** The encoded final-piece event carries the file, upload ID and row count. */
    export interface Encoded {
      readonly _tag: "LastSent"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  /** The person asked to stop the upload. */
  export type CancelPressed = Extract<Message, { readonly _tag: "CancelPressed" }>
  /** The cancellation request identifies the file and any staging upload. */
  export namespace CancelPressed {
    /** The encoded cancellation request uses null when staging has not started. */
    export interface Encoded {
      readonly _tag: "CancelPressed"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  /** The reader or server reported a problem with the file. */
  export type Refused = Extract<Message, { readonly _tag: "Refused" }>
  /** The refusal event carries the file problem shown to the person. */
  export namespace Refused {
    /** The encoded refusal event preserves the reason and suggested next action. */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
    }
  }
  /** The reader could not load code from this deployment. */
  export type Outdated = Extract<Message, { readonly _tag: "Outdated" }>
  /** The outdated event names the file to retain for another attempt. */
  export namespace Outdated {
    /** The encoded outdated event carries the filename needed after reload. */
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  /** A read or save failed with a message for the person. */
  export type Failed = Extract<Message, { readonly _tag: "Failed" }>
  /** The failure event identifies the file, failed step and message. */
  export namespace Failed {
    /** The encoded failure event carries the step and the original explanation. */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly fileName: string
      readonly step: UploadFailureStep.Encoded
      readonly message: string
    }
  }
  /** The upload run finished or its owner left the organization. */
  export type Ended = Extract<Message, { readonly _tag: "Ended" }>
  /** The end event clears the local upload state. */
  export namespace Ended {
    /** The encoded end event requires only its tag. */
    export interface Encoded {
      readonly _tag: "Ended"
    }
  }
  /** The person dismissed the upload status. */
  export type Dismissed = Extract<Message, { readonly _tag: "Dismissed" }>
  /** The dismissal event clears the status the person has finished reading. */
  export namespace Dismissed {
    /** The encoded dismissal event requires only its tag. */
    export interface Encoded {
      readonly _tag: "Dismissed"
    }
  }
  /** All encoded events that can change the local upload. */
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

/** Effects the upload runner performs after setting the new state. */
export const Intent = S.TaggedUnion({
  MarkLast: {},
  PrefetchReview: {}
}).annotate({ description: "Work that follows publication of an upload state" })
export type Intent = typeof Intent.Type
export declare namespace Intent {
  /** The runner must mark the live upload as past its last cancellable request. */
  export type MarkLast = Extract<Intent, { readonly _tag: "MarkLast" }>
  /** The marker applies to the current live upload. */
  export namespace MarkLast {
    /** The encoded marker carries no upload data. */
    export interface Encoded {
      readonly _tag: "MarkLast"
    }
  }
  /** The runner should start loading the review screen during saving. */
  export type PrefetchReview = Extract<Intent, { readonly _tag: "PrefetchReview" }>
  /** The prefetch intent requests review code after saving progress has been published. */
  export namespace PrefetchReview {
    /** The encoded prefetch request carries no file or row data. */
    export interface Encoded {
      readonly _tag: "PrefetchReview"
    }
  }
  /** All encoded requests for work produced by an upload transition. */
  export type Encoded = MarkLast.Encoded | PrefetchReview.Encoded
}

/** Before anyone chooses a file, nothing is uploading. */
export const initial = State.cases.Idle.make({})

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

/** The upload facts in a message determine the next screen and the work to run once it is published. */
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
    Refused: ({ problem }) => ({ state: State.cases.Refused.make({ problem }), intents: [] }),
    Outdated: ({ fileName }) => ({ state: State.cases.Outdated.make({ fileName }), intents: [] }),
    Failed: ({ fileName, step, message }) => ({
      state: State.cases.Failed.make({ fileName, step, message }),
      intents: []
    }),
    Ended: () => ({ state: initial, intents: [] }),
    Dismissed: () => ({ state: initial, intents: [] })
  })
)

/** True while Cancel still stops something: the file is being read or its rows saved. */
export const isStoppable = State.isAnyOf(["Reading", "Saving"])

/** True from the moment a file is chosen until its upload has ended: arrived, cancelled, failed, refused or outdated. */
export const isBusy = (state: State): boolean => !State.isAnyOf(["Idle", "Failed", "Refused", "Outdated"])(state)
