/**
 * How the import endpoints (Confirm, Take back, Remove, and the reopen they depend on, and a request for suggestions)
 * record their command in the catalog's model, as the signed-in person, what a press names, and what the model holds of
 * an import. Each send waits until `DraftRows` has written the event, so the view the endpoint answers names the
 * import's new last change. The one thing not to break: the model alone decides whether a press stands, and every send
 * carries the press's own command id, so a press sent again is answered with the first receipt.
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
import { $I } from "../internal/identity.ts"
import type { ImportNotFound, NotOpen, NotPermitted, ReviewMovedOn, StillBeingTakenBack } from "./Import.rejection.ts"
import type { ConfirmPlanExpired, NotWhatWasShown, PlanBehind } from "./commands/ConfirmImport.command.ts"
import type { HasItemsInForce } from "./commands/RemoveImport.command.ts"
import type { NotClosed } from "./commands/ReopenImport.command.ts"
import type { ItemsStillBeingWritten, MoreKeptThanInForce, NotImported } from "./commands/TakeBackImport.command.ts"
import type { ConfirmTaken } from "./values/ConfirmTaken.value.ts"
import type { TakeBackCounts } from "./values/TakeBackCounts.value.ts"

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
  | ItemsStillBeingWritten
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
   * Whether the model holds the import, open, imported or taken back. One it has no record of is gone from the app: it
   * was staged before the model, or before a restart of a server that keeps its models in memory. Where the model
   * cannot be read, nobody knows, and the import counts as held: the read is logged and never fails.
   */
  readonly known: (input: { readonly importId: ImportId }) => Effect.Effect<boolean>
  /**
   * The id of the confirm in force as the model holds the import, also while its items are still being written and
   * after a reopen. None where every confirm was taken back, or none was made. A model that cannot be read is logged
   * and fails `StorageUnavailable`.
   */
  readonly confirmInForce: (input: {
    readonly importId: ImportId
  }) => Effect.Effect<O.Option<string>, StorageUnavailable>
  /**
   * What a press of the import names now: the last change `DraftRows` wrote, and what a confirm would do. None when
   * it could not be read.
   */
  readonly press: (input: {
    readonly importId: ImportId
    readonly actor: Member
  }) => Effect.Effect<O.Option<PressPicture>>
  /**
   * Waits for `DraftRows` to reach the import's last change (at most 10 seconds), stages the plan under `commandId`
   * and sends `ConfirmImport` under it. A resend under the same id is answered with the first receipt. `NotOpen`
   * means another press's confirm stands: an import closed by this press's own confirm is answered as taken. Answers
   * the stored items the plan was staged to replace.
   */
  readonly confirm: (input: {
    readonly importId: ImportId
    readonly actor: Member
    readonly commandId: ConfirmId
    readonly seen: number
    readonly shown: string
  }) => Effect.Effect<ConfirmTaken, ConfirmRefused | StorageUnavailable>
  /**
   * Sends `TakeBackImport` with the changed items counted before the press, under the press's id. A press the model
   * accepted is taken when it is sent again, with the same counts or others, whatever the import did since.
   */
  readonly takeBack: (input: {
    readonly importId: ImportId
    readonly commandId: string
    readonly seen: number
    readonly counts: TakeBackCounts
  }) => Effect.Effect<void, TakeBackRefused | StorageUnavailable>
  /**
   * Whether a confirm the model took is still being written (`ConfirmHeld`). The model is asked only while a press of
   * the import is settled neither way. If it cannot be read then, nobody knows whether that press stands: the read
   * fails `StorageUnavailable`, to be tried again, and never answers `NotHeld`. An import the model has no record of
   * answers `NotHeld`, and so does one the model's read shows at a change the draft row is already past: it was reopened.
   */
  readonly heldConfirm: (input: {
    /** The last change the import's draft row was written at. */
    readonly change: number
    readonly importId: ImportId
    readonly organizationId: OrganizationId
  }) => Effect.Effect<ConfirmHeld, StorageUnavailable>
  /**
   * Whether the plan of this press is staged and ended neither way. Read from the rows alone, never from the model, so
   * it answers at once while the model writes an import. The model may have refused such a press, and a press whose plan
   * was kept for good is no longer among them: this alone says only that the press arrived.
   */
  readonly confirmWaits: (input: {
    readonly importId: ImportId
    readonly organizationId: OrganizationId
    readonly commandId: ConfirmId
  }) => Effect.Effect<boolean, StorageUnavailable>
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
