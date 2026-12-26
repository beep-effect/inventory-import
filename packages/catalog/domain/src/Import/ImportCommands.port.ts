/**
 * How the import endpoints that read D1 first (Confirm, Take back, Remove, and the reopen they depend on, and a request
 * for suggestions) record their command in the catalog's model, as the signed-in person, and what a press names. The
 * site's Worker gives it; a server run without a model gives none, and the endpoints then write only what they write
 * today. Each send waits until `DraftRows` has written the event, so the view the endpoint answers names the import's
 * new last change. The one thing not to break: a refusal of the model is answered before anything is written to D1, and
 * every send carries the press's own command id, so a press sent again is answered with the first receipt.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ConfirmStillSaving } from "../Confirm/ConfirmStillSaving.rejection.ts"
import type { ConfirmHeld } from "../Confirm/values/ConfirmHeld.value.ts"
import type { SeededTakeBack } from "../Item/values/SeededTakeBack.value.ts"
import { $I } from "../internal/identity.ts"
import type { ImportNotFound, NotOpen, NotPermitted, ReviewMovedOn, StillBeingTakenBack } from "./Import.rejection.ts"
import type { ConfirmPlanExpired, NotWhatWasShown, PlanBehind } from "./commands/ConfirmImport.command.ts"
import type { HasItemsInForce } from "./commands/RemoveImport.command.ts"
import type { NotClosed } from "./commands/ReopenImport.command.ts"
import type { ItemsStillBeingWritten, MoreKeptThanInForce, NotImported } from "./commands/TakeBackImport.command.ts"
import type { ConfirmTaken } from "./values/ConfirmTaken.value.ts"
import type { TakeBackCounts } from "./values/TakeBackCounts.value.ts"
import type { TakeBackHeld } from "./values/TakeBackHeld.value.ts"

/**
 * What the model may refuse a confirm with, or the handler's wait for `DraftRows` answer, before anything is written:
 * `ItemsStillBeingWritten` when an item it would create or replace is one an earlier import is still writing.
 *
 * @category errors
 */
export type ConfirmRefused =
  | ConfirmPlanExpired
  | ConfirmStillSaving
  | ImportNotFound
  | ItemsStillBeingWritten
  | NotOpen
  | NotPermitted
  | NotWhatWasShown
  | PlanBehind
  | ReviewMovedOn
  | StillBeingTakenBack

/**
 * What the model may refuse a take-back with.
 *
 * @category errors
 */
export type TakeBackRefused =
  | ImportNotFound
  | ItemsStillBeingWritten
  | MoreKeptThanInForce
  | NotImported
  | NotPermitted
  | ReviewMovedOn

/**
 * What the model may refuse a reopen with, or the wait for an earlier reopen to reach the draft rows.
 *
 * @category errors
 */
export type ReopenRefused =
  | ConfirmStillSaving
  | ImportNotFound
  | ItemsStillBeingWritten
  | NotClosed
  | NotPermitted
  | ReviewMovedOn
  | StillBeingTakenBack

/**
 * What the model may refuse a removal with.
 *
 * @category errors
 */
export type RemoveRefused =
  | HasItemsInForce
  | ImportNotFound
  | NotOpen
  | NotPermitted
  | ReviewMovedOn
  | StillBeingTakenBack

/**
 * The import's commands as the endpoints send them, and what a press names.
 *
 * @category services
 */
export interface ImportCommandsShape {
  /**
   * What a press of the import names now: the last change `DraftRows` wrote, and what a confirm would do. None when
   * it could not be read. An import the model has no record of still answers one: `ImportView.legacyReview` tells it.
   */
  readonly press: (input: {
    readonly importId: ImportId
    readonly actor: Member
  }) => Effect.Effect<O.Option<PressPicture>>
  /**
   * Waits for `DraftRows` to reach the import's last change (at most 10 seconds), stages the plan under `commandId`
   * and sends `ConfirmImport` under it. A resend under the same id is answered with the first receipt. `NotOpen`
   * means another press's confirm stands: an import closed by this press's own confirm is answered as taken. Answers
   * the stored items the plan was staged to replace, and where the press's Activity line is kept: `ByTheModel` where
   * the model holds this press's confirm, `WithTheWrite` where it let the press through over an earlier press whose D1
   * write failed, whose confirm it still holds, so the model keeps no line for this one. A press let through that way
   * is refused with `NotWhatWasShown` like any other when it would do something else than the person was shown.
   */
  readonly confirm: (input: {
    readonly importId: ImportId
    readonly actor: Member
    readonly commandId: ConfirmId
    readonly seen: number
    readonly shown: string
  }) => Effect.Effect<ConfirmTaken, ConfirmRefused | StorageUnavailable>
  /**
   * Sends `TakeBackImport` with what D1 counts of the changed items, under the press's id. A press the model accepted
   * is answered with its first receipt when it is sent again with the same input, whatever the import did since.
   */
  readonly takeBack: (input: {
    readonly importId: ImportId
    readonly commandId: string
    readonly seen: number
    readonly counts: TakeBackCounts
  }) => Effect.Effect<void, TakeBackRefused | StorageUnavailable>
  /**
   * Once the take-back `takeBack` of an import the model has no record of is written to D1, sends `RemoveItem` for
   * each item the seed copied of the import into the model that D1 no longer holds (`takeBackSeeded`), as the person
   * taking it back, and waits until `ItemRows` has written what it removed. An item D1 still holds (a changed record
   * the take-back kept) is left. It never fails: D1's take-back is written, so a refusal, or a model that cannot be
   * reached, is logged with what it touched, and the answer counts it refused.
   */
  readonly takeBackSeeded: (input: {
    readonly importId: ImportId
    readonly organizationId: OrganizationId
    readonly takeBack: string
  }) => Effect.Effect<SeededTakeBack>
  /**
   * Where the model's view of the import holds its take-back (`TakeBackHeld`): `Walked` is what a take-back cut off
   * between the model's write and D1's leaves behind once the model is done with it. `NoRecord` for an import the model
   * has no record of, and `NotHeld` for every other state: the view may be behind a take-back the model has just taken,
   * so it does not say that a press whose answer was lost was not taken. If the view cannot be read, nobody knows
   * whether a take-back stands: the read is logged and fails `StorageUnavailable`, and answers neither.
   */
  readonly heldTakenBack: (input: { readonly importId: ImportId }) => Effect.Effect<TakeBackHeld, StorageUnavailable>
  /**
   * Where the model holds the confirm of an import today's tables still show open (`ConfirmHeld`): `CutOff`, with the
   * plan it took, once it wrote its own record of the confirm, however old the press is; `Writing` before that. The
   * model is asked only while there is no such record and a press of the import is settled neither way. If it cannot be
   * read then, nobody knows whether that press stands: the read fails `StorageUnavailable`, to be tried again, and never
   * answers `NotHeld`. An import the model has no record of answers `NotHeld`.
   */
  readonly heldConfirm: (input: {
    readonly importId: ImportId
    readonly organizationId: OrganizationId
  }) => Effect.Effect<ConfirmHeld, StorageUnavailable>
  /**
   * Sends `ReopenImport` naming the import's last change as the model holds it, under `commandId`.
   * `DraftRows` opens the draft and records the Activity line together. An already open import waits up to
   * ten seconds for those rows before returning `NotClosed`, or answers `ConfirmStillSaving` on timeout.
   */
  readonly reopen: (input: {
    readonly importId: ImportId
    readonly commandId: string
  }) => Effect.Effect<void, ReopenRefused | StorageUnavailable>
  /** Sends `RemoveImport` under the press's id; `DraftRows` then removes the draft's rows and writes the audit line. */
  readonly remove: (input: {
    readonly importId: ImportId
    readonly commandId: string
    readonly seen: number
  }) => Effect.Effect<void, RemoveRefused | StorageUnavailable>
}

/**
 * The site's client of the import's commands in the catalog's model.
 *
 * @category services
 */
export class ImportCommands extends Context.Service<ImportCommands, ImportCommandsShape>()($I.id("ImportCommands")) {}
