/**
 * Why a request about an import or an upload is refused, each with a sentence for the person.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Forbidden } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { englishFailure } from "./ReviewFailure.catalog.ts"
import { ReviewFailure } from "./values/ReviewFailure.value.ts"
import { StaleAccept } from "./values/StaleAccept.value.ts"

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
 * a decision: a confirm writes only what its screen showed. `revision` is where the draft is now, so the screen reads
 * the import again, shows what changed with its new totals, and the person confirms again.
 *
 * @see {@link DraftMoved.Encoded} for fields such as `_tag` and `detail`
 * @category errors
 */
export class DraftMoved extends S.TaggedError<DraftMoved, { readonly brand: unique symbol }>($I.id("DraftMoved"))(
  "DraftMoved",
  {
    detail: S.Union([
      ReviewFailure.cases.MovedConfirm,
      ReviewFailure.cases.MovedDownload,
      ReviewFailure.cases.MovedReviewDownload,
      ReviewFailure.cases.MovedTakeBack,
      ReviewFailure.cases.MovedRemove,
      ReviewFailure.cases.ChangedItem,
      ReviewFailure.cases.ChangedCompared,
      ReviewFailure.cases.ChangedReplacement
    ]),
    revision: S.Int.annotateKey({ description: "The draft's revision now: later than the one the confirm named" })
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
          | "MovedDownload"
          | "MovedReviewDownload"
          | "MovedTakeBack"
          | "MovedRemove"
          | "ChangedItem"
          | "ChangedCompared"
          | "ChangedReplacement"
      }
    >
    readonly revision: number
  }
}

/**
 * A save or a confirm named a revision later than the draft's (a row's `madeOn`, or the confirm's `revision`). Nothing was written
 *
 * **Details**
 *
 * A save or a confirm named a revision of the draft the server has not reached: a `madeOn` of a row, or the confirm's
 * `revision`, later than the draft's. No screen of ours sends one; the server does not take the client's word for a
 * revision, so an accept cannot pass as made after a match it was made before. Nothing was written.
 *
 * @see {@link RevisionAhead.Encoded} for fields such as `_tag` and `detail`
 * @category errors
 */
export class RevisionAhead extends S.TaggedError<RevisionAhead, { readonly brand: unique symbol }>(
  $I.id("RevisionAhead")
)(
  "RevisionAhead",
  {
    detail: ReviewFailure.cases.Ahead,
    revision: S.Int.annotateKey({ description: "The draft's revision now: the latest a request may name" })
  },
  {
    description:
      "A save or a confirm named a revision later than the draft's (a row's `madeOn`, or the confirm's `revision`). Nothing was written",
    httpApiStatus: 400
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
export declare namespace RevisionAhead {
  /**
   * `RevisionAhead` on the wire.
   *
   * @see {@link RevisionAhead} for the schema that checks fields such as `_tag` and `detail`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RevisionAhead"
    readonly detail: Extract<ReviewFailure.Encoded, { readonly _tag: "Ahead" }>
    readonly revision: number
  }
}

/**
 * A confirm carried decisions of its own (`set` or `clear` not empty). Nothing was written: each decision is saved first
 *
 * **Details**
 *
 * A confirm carried decisions in its own request: rows decided (`set`) or decisions taken back (`clear`). The
 * catalog's model plans a confirm from the decisions it has recorded, so a decision that travels only with the confirm
 * would be written by today's write and not by the model's. The screen saves each decision as it is made and sends
 * none with its confirm; a caller that does is refused before anything is sent or written, and saves the decisions
 * first.
 *
 * @see {@link DecisionsInConfirm.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class DecisionsInConfirm extends S.TaggedError<DecisionsInConfirm, { readonly brand: unique symbol }>(
  $I.id("DecisionsInConfirm")
)(
  "DecisionsInConfirm",
  { detail: ReviewFailure.cases.DecisionsInConfirm },
  {
    description:
      "A confirm carried decisions of its own (`set` or `clear` not empty). Nothing was written: each decision is saved first",
    httpApiStatus: 400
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
export declare namespace DecisionsInConfirm {
  /**
   * `DecisionsInConfirm` on the wire.
   *
   * @see {@link DecisionsInConfirm} for the schema that checks the `_tag` and `detail` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DecisionsInConfirm"
    readonly detail: Extract<ReviewFailure.Encoded, { readonly _tag: "DecisionsInConfirm" }>
  }
}

/**
 * What the request was worked out against kept changing under every try: the import (a column matched, or, for a save of rows that waited, any save), or the stored items, created rows or suggestions its judgement read. Nothing was written; `reason` says which
 *
 * **Details**
 *
 * Nothing was written. Either a confirm's items are still being written, a take-back is still finishing, or the
 * request is simply to be tried again; or what a save, a confirm or a match was worked out against kept changing
 * under every try. It is the
 * import (a column matched, or, for a save of rows that waited, any save), or what the judgement of a Replace
 * or Keep-stored across a re-match read beside it (a stored item edited, replaced, created or taken back, a row an
 * earlier confirm created, a suggestion stored), or both: `reason` says which. The same limit holds in every store; the
 * person tries again.
 *
 * @see {@link DraftBusy.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class DraftBusy extends S.TaggedError<DraftBusy, { readonly brand: unique symbol }>($I.id("DraftBusy"))(
  "DraftBusy",
  {
    detail: S.Union([
      ReviewFailure.cases.BusyDraft,
      ReviewFailure.cases.BusyItems,
      ReviewFailure.cases.BusyBoth,
      ReviewFailure.cases.Retry,
      ReviewFailure.cases.StillWriting,
      ReviewFailure.cases.StillTakingBack
    ])
  },
  {
    description:
      "What the request was worked out against kept changing under every try: the import (a column matched, or, for a save of rows that waited, any save), or the stored items, created rows or suggestions its judgement read. Nothing was written; `reason` says which",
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
      { readonly _tag: "BusyDraft" | "BusyItems" | "BusyBoth" | "Retry" | "StillWriting" | "StillTakingBack" }
    >
  }
}

/**
 * The confirm carried decisions made before a column they rest on was matched again: accepts, undone fixes, Replaces or Keep-storeds, keeps of one of two. Nothing was written; `accepts` names them
 *
 * **Details**
 *
 * The confirm carried a decision made before a column it rests on was matched again (judged row by row on its
 * `madeOn`): an accept or an undone fix of that field, a Replace, Keep-stored or keep-one-of-two after the SKU's
 * column, a Replace or Keep-stored whose row now compares otherwise after another column. Confirming would import a
 * row the screen does not show as it would be written. Nothing was written. `accepts` names each by row, field and
 * kind (the name is older than the kinds); the screen takes them back, shows the rows open again, and the person
 * confirms again.
 *
 * @see {@link AcceptsTakenBack.Encoded} for the `_tag` and `accepts` fields
 * @category errors
 */
export class AcceptsTakenBack extends S.TaggedError<AcceptsTakenBack, { readonly brand: unique symbol }>(
  $I.id("AcceptsTakenBack")
)(
  "AcceptsTakenBack",
  {
    accepts: S.Array(StaleAccept).annotateKey({
      description:
        "The decisions that would not be applied, each by row, field and kind (accept, stored, twin, undo), not only accepts"
    })
  },
  {
    description:
      "The confirm carried decisions made before a column they rest on was matched again: accepts, undone fixes, Replaces or Keep-storeds, keeps of one of two. Nothing was written; `accepts` names them",
    httpApiStatus: 409
  }
) {
  /** The English shown by existing callers after decoding the failure. */
  get reason(): string {
    const named = A.dedupe(A.map(this.accepts, (entry) => entry.field))
    const rows = A.dedupe(A.map(this.accepts, (entry) => entry.rowId)).length
    const cases = ReviewFailure.cases
    const form =
      named.length === 1
        ? rows === 1
          ? cases.OneFieldOneRow
          : cases.OneFieldSeveralRows
        : rows === 1
          ? cases.SeveralFieldsOneRow
          : cases.SeveralFieldsSeveralRows
    return englishFailure(form.make({ named, rows }))
  }
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly is = S.is(this)
}
export declare namespace AcceptsTakenBack {
  /**
   * `AcceptsTakenBack` on the wire.
   *
   * @see {@link AcceptsTakenBack} for the schema that checks the `_tag` and `accepts` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AcceptsTakenBack"
    readonly accepts: ReadonlyArray<StaleAccept.Encoded>
  }
}

/**
 * The import cannot be removed because it has already created items: it is confirmed, or it was confirmed once and opened again to finish the rows it left out
 *
 * **Details**
 *
 * The import cannot be removed because it has already created items: it is confirmed, or it was confirmed once and
 * opened again to finish the rows it left out. Its items, its row-by-row result and the item of who decided each
 * changed value all point at it, so it stays. Only a file nobody has confirmed yet can be removed.
 *
 * @see {@link ImportKept.Encoded} for the `_tag` and `detail` fields
 * @category errors
 */
export class ImportKept extends S.TaggedError<ImportKept, { readonly brand: unique symbol }>($I.id("ImportKept"))(
  "ImportKept",
  { detail: S.Union([ReviewFailure.cases.KeptConfirmed, ReviewFailure.cases.KeptOpen]) },
  {
    description:
      "The import cannot be removed because it has already created items: it is confirmed, or it was confirmed once and opened again to finish the rows it left out",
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
    readonly detail: Extract<ReviewFailure.Encoded, { readonly _tag: "KeptConfirmed" | "KeptOpen" }>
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
export const CommitRejection = S.Union([
  Forbidden,
  ImportNotFound,
  AlreadyImported,
  DraftMoved,
  AcceptsTakenBack,
  RevisionAhead,
  DecisionsInConfirm,
  DraftBusy
]).pipe($I.annotate("CommitRejection", { description: "Why a confirm is refused" }), S.toTaggedUnion("_tag"))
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
    | AcceptsTakenBack.Encoded
    | RevisionAhead.Encoded
    | DecisionsInConfirm.Encoded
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
