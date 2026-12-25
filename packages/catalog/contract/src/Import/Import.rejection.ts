/**
 * Why a request about an import or an upload is refused, each with a sentence for the person.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Forbidden } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { englishFailure } from "./ReviewFailure.catalog.ts"
import { ReviewFailure } from "./values/ReviewFailure.value.ts"

/**
 * The import id in the address matches nothing in the caller's organization
 *
 * **Details**
 *
 * The import id in the address matches nothing in the caller's organization. `organizationId` is the organization the
 * server looked in, the caller's own: a tab whose session was switched to another organization elsewhere tells that
 * from an import that was removed, and erases nothing it keeps for the person on the first.
 *
 * @see {@link ImportNotFound.Encoded} for fields such as `_tag` and `detail`
 * @category errors
 */
export class ImportNotFound extends S.TaggedError<ImportNotFound, { readonly brand: unique symbol }>(
  $I.id("ImportNotFound")
)(
  "ImportNotFound",
  {
    detail: ReviewFailure.cases.MissingImport,
    organizationId: OrganizationId.annotateKey({ description: "The organization the server looked in: the caller's" })
  },
  { description: "The import id in the address matches nothing in the caller's organization", httpApiStatus: 404 }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    return englishFailure(this.detail)
  }
  /** A refusal: one Info line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  static readonly is = S.is(this)
}
export declare namespace ImportNotFound {
  /**
   * `ImportNotFound` on the wire.
   *
   * @see {@link ImportNotFound} for the schema that checks fields such as `_tag` and `detail`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportNotFound"
    readonly detail: Extract<ReviewFailure.Encoded, { readonly _tag: "MissingImport" }>
    readonly organizationId: string
  }
}

/**
 * The import was already confirmed: nothing was written
 *
 * **Details**
 *
 * The import was already confirmed. A second confirm is refused instead of running again.
 *
 * @see {@link AlreadyImported.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class AlreadyImported extends S.TaggedError<AlreadyImported, { readonly brand: unique symbol }>(
  $I.id("AlreadyImported")
)(
  "AlreadyImported",
  { detail: ReviewFailure.cases.AlreadyImported },
  { description: "The import was already confirmed: nothing was written", httpApiStatus: 409 }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    return englishFailure(this.detail)
  }
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace AlreadyImported {
  /**
   * `AlreadyImported` on the wire.
   *
   * @see {@link AlreadyImported} for the schema that checks the `_tag` and `detail` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AlreadyImported"
    readonly detail: Extract<ReviewFailure.Encoded, { readonly _tag: "AlreadyImported" }>
  }
}

/**
 * The confirm named an older revision of the draft than the one stored: somebody changed the import since this screen read it. Nothing was written
 *
 * **Details**
 *
 * A confirm, a download, a take-back or a remove named an older draft than the one stored, or a stored item, a
 * comparison or a replacement its screen had seen has changed: somebody else decided a row or matched a column since
 * the screen that confirmed last read the import (storing a suggestion does not move the draft). Nothing was written, not an item and not
 * a decision: a confirm writes only what its screen showed. `change` and `revision` are where the import is now, so the
 * screen reads it again until it is as far, shows what changed with its new totals, and the person confirms again. A
 * decision or a match moves `change` alone. A press that named an older change is told a later one than it named, also
 * while the stored draft has not caught up with the import's last change. A confirm of an import started before an
 * update (`StartedBeforeUpdate`) is refused this way too: read again, its page offers no Confirm and says to load the
 * file again.
 *
 * @see {@link DraftMoved.Encoded} for fields such as `_tag` and `detail`
 * @category errors
 */
export class DraftMoved extends S.TaggedError<DraftMoved, { readonly brand: unique symbol }>($I.id("DraftMoved"))(
  "DraftMoved",
  {
    detail: S.Union([
      ReviewFailure.cases.MovedConfirm,
      ReviewFailure.cases.StartedBeforeUpdate,
      ReviewFailure.cases.MovedDownload,
      ReviewFailure.cases.MovedReviewDownload,
      ReviewFailure.cases.MovedTakeBack,
      ReviewFailure.cases.MovedRemove,
      ReviewFailure.cases.ChangedItem,
      ReviewFailure.cases.ChangedCompared,
      ReviewFailure.cases.ChangedReplacement
    ]),
    change: S.Int.annotateKey({
      description:
        "The import's last change now, as far as the server knows: later than a press that named an older one"
    }),
    revision: S.Int.annotateKey({
      description:
        "The draft's revision now. The same as the screen's where only a decision or a match was made, or only a stored item changed"
    })
  },
  {
    description:
      "The confirm named an older revision of the draft than the one stored: somebody changed the import since this screen read it. Nothing was written",
    httpApiStatus: 409
  }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    return englishFailure(this.detail)
  }
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace DraftMoved {
  /**
   * `DraftMoved` on the wire.
   *
   * @see {@link DraftMoved} for the schema that checks fields such as `_tag` and `detail`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftMoved"
    readonly detail: Extract<
      ReviewFailure.Encoded,
      {
        readonly _tag:
          | "MovedConfirm"
          | "StartedBeforeUpdate"
          | "MovedDownload"
          | "MovedReviewDownload"
          | "MovedTakeBack"
          | "MovedRemove"
          | "ChangedItem"
          | "ChangedCompared"
          | "ChangedReplacement"
      }
    >
    readonly change: number
    readonly revision: number
  }
}

/**
 * The import, or something it waits for, is still being written, so nothing was done; the person tries again
 *
 * **Details**
 *
 * Nothing was written. Either the import kept changing while it was read or its rows were not caught up in time, a
 * confirm's items are still being written, a take-back is still finishing, or the request is simply to be tried again:
 * `detail` says which.
 *
 * @see {@link DraftBusy.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class DraftBusy extends S.TaggedError<DraftBusy, { readonly brand: unique symbol }>($I.id("DraftBusy"))(
  "DraftBusy",
  {
    detail: S.Union([
      ReviewFailure.cases.BusyDraft,
      ReviewFailure.cases.Retry,
      ReviewFailure.cases.StillWriting,
      ReviewFailure.cases.StillTakingBack
    ])
  },
  {
    description:
      "The import, or something it waits for, is still being written, so nothing was done; the person tries again",
    httpApiStatus: 409
  }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    return englishFailure(this.detail)
  }
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace DraftBusy {
  /**
   * `DraftBusy` on the wire.
   *
   * @see {@link DraftBusy} for the schema that checks the `_tag` and `detail` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftBusy"
    readonly detail: Extract<
      ReviewFailure.Encoded,
      { readonly _tag: "BusyDraft" | "Retry" | "StillWriting" | "StillTakingBack" }
    >
  }
}

/**
 * The import must stay while it is closed, has items in force or is still being taken back
 *
 * @see {@link ImportKept.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class ImportKept extends S.TaggedError<ImportKept, { readonly brand: unique symbol }>($I.id("ImportKept"))(
  "ImportKept",
  {
    detail: S.Union([
      ReviewFailure.cases.KeptConfirmed,
      ReviewFailure.cases.KeptOpen,
      ReviewFailure.cases.KeptDuringTakeBack
    ])
  },
  {
    description: "The import must stay while it is closed, has items in force or is still being taken back",
    httpApiStatus: 409
  }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    return englishFailure(this.detail)
  }
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace ImportKept {
  /**
   * `ImportKept` on the wire.
   *
   * @see {@link ImportKept} for the schema that checks the `_tag` and `detail` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportKept"
    readonly detail: Extract<
      ReviewFailure.Encoded,
      { readonly _tag: "KeptConfirmed" | "KeptOpen" | "KeptDuringTakeBack" }
    >
  }
}

/**
 * The upload id matches no unfinished upload of the caller: it was cancelled, it finished already, or it was left for over an hour and deleted
 *
 * **Details**
 *
 * The upload id matches no unfinished upload of the caller: it was cancelled, it finished already, or it was left
 * for over an hour and deleted. The rows are not on the server; the file has to be chosen again.
 *
 * @see {@link UploadNotFound.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class UploadNotFound extends S.TaggedError<UploadNotFound, { readonly brand: unique symbol }>(
  $I.id("UploadNotFound")
)(
  "UploadNotFound",
  { detail: ReviewFailure.cases.MissingUpload },
  {
    description:
      "The upload id matches no unfinished upload of the caller: it was cancelled, it finished already, or it was left for over an hour and deleted",
    httpApiStatus: 404
  }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    return englishFailure(this.detail)
  }
  /** A refusal: one Info line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Info"
  }

  static readonly is = S.is(this)
}
export declare namespace UploadNotFound {
  /**
   * `UploadNotFound` on the wire.
   *
   * @see {@link UploadNotFound} for the schema that checks the `_tag` and `detail` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UploadNotFound"
    readonly detail: Extract<ReviewFailure.Encoded, { readonly _tag: "MissingUpload" }>
  }
}

// Each command's refusals, closed once: the endpoint declares the members (`error: X.members`, a status each), and a
// caller tells them apart with the union's own `match`, `guards` and `isAnyOf`.

/**
 * Why a piece of an upload, or its finish, is refused
 *
 * **Details**
 *
 * Why a piece of an upload, or its finish, is refused: each refusal `putChunk` and `finishUpload` answers with.
 *
 * @see {@link UploadRejection.Encoded} for the input alternatives `Forbidden.Encoded` and `UploadNotFound.Encoded`
 * @category models
 */
export const UploadRejection = S.Union([Forbidden, UploadNotFound]).pipe(
  $I.annotate("UploadRejection", { description: "Why a piece of an upload, or its finish, is refused" }),
  S.toTaggedUnion("_tag")
)
export type UploadRejection = typeof UploadRejection.Type
export declare namespace UploadRejection {
  /**
   * `UploadRejection` on the wire.
   *
   * @see {@link UploadRejection} for the schema that distinguishes the cases `Forbidden.Encoded` and `UploadNotFound.Encoded`
   * @category models
   */
  export type Encoded = Forbidden.Encoded | UploadNotFound.Encoded
}

/**
 * Why a confirm is refused
 *
 * **Details**
 *
 * Why a confirm is refused: each refusal `commit` answers with.
 *
 * @see {@link CommitRejection.Encoded} for the input alternatives including `Forbidden.Encoded` and `ImportNotFound.Encoded`
 * @category models
 */
export const CommitRejection = S.Union([Forbidden, ImportNotFound, AlreadyImported, DraftMoved, DraftBusy]).pipe(
  $I.annotate("CommitRejection", { description: "Why a confirm is refused" }),
  S.toTaggedUnion("_tag")
)
export type CommitRejection = typeof CommitRejection.Type
export declare namespace CommitRejection {
  /**
   * `CommitRejection` on the wire.
   *
   * @see {@link CommitRejection} for the schema that distinguishes the cases including `Forbidden.Encoded` and `ImportNotFound.Encoded`
   * @category models
   */
  export type Encoded =
    | Forbidden.Encoded
    | ImportNotFound.Encoded
    | AlreadyImported.Encoded
    | DraftMoved.Encoded
    | DraftBusy.Encoded
}

/**
 * Why taking a confirmed import back is refused
 *
 * **Details**
 *
 * Why taking a confirmed import back is refused: each refusal `takeBack` answers with.
 *
 * @see {@link TakeBackRejection.Encoded} for the input alternatives including `Forbidden.Encoded` and `ImportNotFound.Encoded`
 * @category models
 */
export const TakeBackRejection = S.Union([Forbidden, ImportNotFound, DraftMoved, DraftBusy]).pipe(
  $I.annotate("TakeBackRejection", { description: "Why taking a confirmed import back is refused" }),
  S.toTaggedUnion("_tag")
)
export type TakeBackRejection = typeof TakeBackRejection.Type
export declare namespace TakeBackRejection {
  /**
   * `TakeBackRejection` on the wire.
   *
   * @see {@link TakeBackRejection} for the schema that distinguishes the cases including `Forbidden.Encoded` and `ImportNotFound.Encoded`
   * @category models
   */
  export type Encoded = Forbidden.Encoded | ImportNotFound.Encoded | DraftMoved.Encoded | DraftBusy.Encoded
}

/**
 * Why reopening a taken-back import is refused
 *
 * **Details**
 *
 * Why reopening a taken-back import is refused: each refusal `reopen` answers with.
 *
 * @see {@link ReopenRejection.Encoded} for the input alternatives including `Forbidden.Encoded` and `ImportNotFound.Encoded`
 * @category models
 */
export const ReopenRejection = S.Union([Forbidden, ImportNotFound, DraftBusy]).pipe(
  $I.annotate("ReopenRejection", { description: "Why reopening a taken-back import is refused" }),
  S.toTaggedUnion("_tag")
)
export type ReopenRejection = typeof ReopenRejection.Type
export declare namespace ReopenRejection {
  /**
   * `ReopenRejection` on the wire.
   *
   * @see {@link ReopenRejection} for the schema that distinguishes the cases including `Forbidden.Encoded` and `ImportNotFound.Encoded`
   * @category models
   */
  export type Encoded = Forbidden.Encoded | ImportNotFound.Encoded | DraftBusy.Encoded
}

/**
 * Why removing an import is refused
 *
 * **Details**
 *
 * Why removing an import is refused: each refusal `remove` answers with.
 *
 * @see {@link RemoveRejection.Encoded} for the input alternatives including `Forbidden.Encoded` and `ImportNotFound.Encoded`
 * @category models
 */
export const RemoveRejection = S.Union([Forbidden, ImportNotFound, ImportKept, DraftMoved]).pipe(
  $I.annotate("RemoveRejection", { description: "Why removing an import is refused" }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type RemoveRejection = typeof RemoveRejection.Type
export declare namespace RemoveRejection {
  /**
   * `RemoveRejection` on the wire.
   *
   * @see {@link RemoveRejection} for the schema that distinguishes the cases including `Forbidden.Encoded` and `ImportNotFound.Encoded`
   * @category models
   */
  export type Encoded = Forbidden.Encoded | ImportNotFound.Encoded | ImportKept.Encoded | DraftMoved.Encoded
}
