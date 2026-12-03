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
  export type Idle = Extract<State, { readonly _tag: "Idle" }>
  export namespace Idle {
    export interface Encoded {
      readonly _tag: "Idle"
    }
  }
  export type Reading = Extract<State, { readonly _tag: "Reading" }>
  export namespace Reading {
    export interface Encoded {
      readonly _tag: "Reading"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  export type Saving = Extract<State, { readonly _tag: "Saving" }>
  export namespace Saving {
    export interface Encoded {
      readonly _tag: "Saving"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  export type Preparing = Extract<State, { readonly _tag: "Preparing" }>
  export namespace Preparing {
    export interface Encoded {
      readonly _tag: "Preparing"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  export type Cancelling = Extract<State, { readonly _tag: "Cancelling" }>
  export namespace Cancelling {
    export interface Encoded {
      readonly _tag: "Cancelling"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  export type Refused = Extract<State, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
    }
  }
  export type Outdated = Extract<State, { readonly _tag: "Outdated" }>
  export namespace Outdated {
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  export type Failed = Extract<State, { readonly _tag: "Failed" }>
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
  export type Started = Extract<Message, { readonly _tag: "Started" }>
  export namespace Started {
    export interface Encoded {
      readonly _tag: "Started"
      readonly fileName: string
    }
  }
  export type ReadProgress = Extract<Message, { readonly _tag: "ReadProgress" }>
  export namespace ReadProgress {
    export interface Encoded {
      readonly _tag: "ReadProgress"
      readonly fileName: string
      readonly rowsRead: number
      readonly rows: RowEstimate.Encoded
    }
  }
  export type SavingStarted = Extract<Message, { readonly _tag: "SavingStarted" }>
  export namespace SavingStarted {
    export interface Encoded {
      readonly _tag: "SavingStarted"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  export type PieceSaved = Extract<Message, { readonly _tag: "PieceSaved" }>
  export namespace PieceSaved {
    export interface Encoded {
      readonly _tag: "PieceSaved"
      readonly fileName: string
      readonly uploadId: string
      readonly rowsSaved: number
      readonly rows: number
    }
  }
  export type LastSent = Extract<Message, { readonly _tag: "LastSent" }>
  export namespace LastSent {
    export interface Encoded {
      readonly _tag: "LastSent"
      readonly fileName: string
      readonly uploadId: string
      readonly rows: number
    }
  }
  export type CancelPressed = Extract<Message, { readonly _tag: "CancelPressed" }>
  export namespace CancelPressed {
    export interface Encoded {
      readonly _tag: "CancelPressed"
      readonly fileName: string
      readonly uploadId: string | null
    }
  }
  export type Refused = Extract<Message, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problem: FileProblem.Encoded
    }
  }
  export type Outdated = Extract<Message, { readonly _tag: "Outdated" }>
  export namespace Outdated {
    export interface Encoded {
      readonly _tag: "Outdated"
      readonly fileName: string
    }
  }
  export type Failed = Extract<Message, { readonly _tag: "Failed" }>
  export namespace Failed {
    export interface Encoded {
      readonly _tag: "Failed"
      readonly fileName: string
      readonly step: UploadFailureStep.Encoded
      readonly message: string
    }
  }
  export type Ended = Extract<Message, { readonly _tag: "Ended" }>
  export namespace Ended {
    export interface Encoded {
      readonly _tag: "Ended"
    }
  }
  export type Dismissed = Extract<Message, { readonly _tag: "Dismissed" }>
  export namespace Dismissed {
    export interface Encoded {
      readonly _tag: "Dismissed"
    }
  }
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
  export type MarkLast = Extract<Intent, { readonly _tag: "MarkLast" }>
  export namespace MarkLast {
    export interface Encoded {
      readonly _tag: "MarkLast"
    }
  }
  export type PrefetchReview = Extract<Intent, { readonly _tag: "PrefetchReview" }>
  export namespace PrefetchReview {
    export interface Encoded {
      readonly _tag: "PrefetchReview"
    }
  }
  export type Encoded = MarkLast.Encoded | PrefetchReview.Encoded
}

/** Before anyone chooses a file, nothing is uploading. */
export const initial = State.cases.Idle.make({})

type Stepped = { readonly state: State; readonly intents: ReadonlyArray<Intent> }

/** The upload facts in a message determine the next screen and the work to run once it is published. */
export const update: {
  (message: Message): (state: State) => Stepped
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
