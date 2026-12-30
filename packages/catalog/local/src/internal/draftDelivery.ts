/**
 * What a device asks of the server to bring one draft to its shared import. The adapter sends each request over HTTP
 * for the member the page belongs to.
 *
 * **Details**
 *
 * A failure settles nothing: what was asked may or may not have happened, and the saved record says what to ask again.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { CancelAnswer } from "@inventory/catalog-domain/Delivery/values/CancelAnswer.value"
import type { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import type { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { SharingRefusal } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import type { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import type { UndoLevel } from "@inventory/catalog-domain/Draft/values/UndoLevel.value"

import { $I } from "./identity.ts"

/**
 * NoAnswer: none came. NotFound: the server does not show it to this member. SessionEnded: sign in again. NotPermitted:
 * the member's role is too low
 *
 * @see {@link StopReason.Encoded} for the input alternatives including `"NoAnswer"` and `"NotFound"`
 * @category models
 */
export const StopReason = LiteralKit(["NoAnswer", "NotFound", "SessionEnded", "NotPermitted"]).pipe(
  $I.annotate("StopReason", {
    description:
      "NoAnswer: none came. NotFound: the server does not show it to this member. SessionEnded: sign in again. NotPermitted: the member's role is too low"
  })
)
export type StopReason = typeof StopReason.Type
export declare namespace StopReason {
  /**
   * The encoded value of `StopReason`, written out.
   *
   * @see {@link StopReason} for the schema that distinguishes cases such as `"NoAnswer"` and `"NotFound"`
   * @category models
   */
  export type Encoded = "NoAnswer" | "NotFound" | "SessionEnded" | "NotPermitted"
}

/**
 * A request that ended without an answer that settles anything
 *
 * @see {@link DeliveryStopped.Encoded} for the `why` field
 * @category errors
 */
export class DeliveryStopped extends S.TaggedError<DeliveryStopped, { readonly brand: unique symbol }>(
  $I.id("DeliveryStopped")
)(
  "DeliveryStopped",
  { why: StopReason.annotateKey({ description: "What stopped it" }) },
  { description: "A request that ended without an answer that settles anything" }
) {
  static readonly is = S.is(this)
}
export declare namespace DeliveryStopped {
  /**
   * The `DeliveryStopped` shape as it is encoded.
   *
   * @see {@link DeliveryStopped} for the schema that checks the `why` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DeliveryStopped"
    readonly why: StopReason.Encoded
  }
}

/**
 * The server answered that it will not take the file
 *
 * @see {@link FileNotTaken.Encoded} for the `reason` field
 * @category errors
 */
export class FileNotTaken extends S.TaggedError<FileNotTaken, { readonly brand: unique symbol }>($I.id("FileNotTaken"))(
  "FileNotTaken",
  { reason: SharingRefusal.annotateKey({ description: "Why the server will not take it" }) },
  { description: "The server answered that it will not take the file" }
) {}
export declare namespace FileNotTaken {
  /**
   * The `FileNotTaken` shape as it is encoded.
   *
   * @see {@link FileNotTaken} for the schema that checks the `reason` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileNotTaken"
    readonly reason: SharingRefusal.Encoded
  }
}

/**
 * What the delivery of a draft asks of the server.
 *
 * @category services
 */
export interface DraftDeliveryShape {
  /** Begins the upload its key is bound to, or answers how that upload stands. */
  readonly begin: (start: UploadStart) => Effect.Effect<AttemptAnswer, FileNotTaken | DeliveryStopped>
  /** Stores one piece. A piece sent again is stored once. */
  readonly put: (input: {
    readonly uploadId: ImportId
    readonly chunk: UploadChunk
  }) => Effect.Effect<void, FileNotTaken | DeliveryStopped>
  /** Makes the upload an import, and answers its id. */
  readonly finish: (uploadId: ImportId) => Effect.Effect<ImportId, FileNotTaken | DeliveryStopped>
  /**
   * Reads the import's review, which holds at least all the import held when it answered `after`. After a reload
   * nothing but the command names that answer: one the import accepted can be sent again, and its receipt says how far
   * the read must be.
   */
  readonly read: (input: {
    readonly importId: ImportId
    readonly after: O.Option<FrozenCommand>
  }) => Effect.Effect<ImportReviewRead, DeliveryStopped>
  /**
   * The history to bring to an undo of the member's own row decision that `change` recorded. None when it is no longer
   * the row's decision, or is not theirs.
   */
  readonly under: (input: {
    readonly importId: ImportId
    readonly change: number
  }) => Effect.Effect<O.Option<UndoLevel>, DeliveryStopped>
  /**
   * Sends a command under its own id. `step` is the choice's id in the draft, which a withdrawal names. A take-back is
   * sent under a step of its own, for the choice's may be withdrawn.
   */
  readonly send: (input: {
    readonly step: Uuid
    readonly sent: FrozenCommand
  }) => Effect.Effect<SendAnswer, DeliveryStopped>
  /** Withdraws the choice `step` names, under the withdrawal's own id. */
  readonly cancel: (input: {
    readonly id: FrozenCommand["id"]
    readonly importId: ImportId
    readonly step: Uuid
  }) => Effect.Effect<CancelAnswer, DeliveryStopped>
}

/**
 * The server as the delivery of a draft sees it. A layer is made for one enrollment, whose member every request names.
 *
 * @category services
 */
export class DraftDelivery extends Context.Service<DraftDelivery, DraftDeliveryShape>()($I.id("DraftDelivery")) {}
