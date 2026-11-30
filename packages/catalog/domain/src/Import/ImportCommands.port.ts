/**
 * How the import endpoints that read D1 first (Confirm, Take back, Remove, and the reopen they depend on) record their
 * command in the catalog's model, as the signed-in person, and what a press names (Benjamin, 2026-11-29: "Three HTTP
 * endpoints"). The site's Worker gives it; a server run without a model gives none, and the endpoints then write only
 * what they write today. Each send waits until `DraftRows` has written the event, so the view the endpoint answers
 * names the import's new last change. The one thing not to break: a refusal of the model is answered before anything
 * is written to D1, and every send carries the press's own command id, so a press sent again is answered with the
 * first receipt.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { Member } from "@inventory/kernel/Member"

import type { ConfirmStillSaving } from "../Confirm/ConfirmStillSaving.rejection.ts"
import type { ImportNotFound, NotOpen, NotPermitted, ReviewMovedOn } from "./Import.rejection.ts"
import type { NotWhatWasShown, PlanBehind } from "./commands/ConfirmImport.command.ts"
import type { HasItemsInForce } from "./commands/RemoveImport.command.ts"
import type { NotClosed } from "./commands/ReopenImport.command.ts"
import type { ItemsStillBeingWritten, MoreKeptThanInForce, NotImported } from "./commands/TakeBackImport.command.ts"
import type { TakeBackCounts } from "./values/TakeBackCounts.value.ts"

/** What the model may refuse a confirm with, or the handler's wait for `DraftRows` answer, before anything is written. */
export type ConfirmRefused =
  | ConfirmStillSaving
  | ImportNotFound
  | NotOpen
  | NotPermitted
  | NotWhatWasShown
  | PlanBehind
  | ReviewMovedOn

/** What the model may refuse a take-back with. */
export type TakeBackRefused =
  | ImportNotFound
  | ItemsStillBeingWritten
  | MoreKeptThanInForce
  | NotImported
  | NotPermitted
  | ReviewMovedOn

/** What the model may refuse a reopen with. */
export type ReopenRefused = ImportNotFound | NotClosed | NotPermitted | ReviewMovedOn

/** What the model may refuse a removal with. */
export type RemoveRefused = HasItemsInForce | ImportNotFound | NotOpen | NotPermitted | ReviewMovedOn

/** The import's commands as the endpoints send them, and what a press names. */
export interface ImportCommandsShape {
  /**
   * What a press of the import names now: the last change `DraftRows` wrote, and what a confirm would do. None when
   * the catalog's model has no rows of the import to read it from.
   */
  readonly press: (input: {
    readonly importId: ImportId
    readonly actor: Member
  }) => Effect.Effect<O.Option<PressPicture>>
  /**
   * Waits for `DraftRows` to reach the import's last change (at most 10 seconds), stages the plan under `commandId`
   * and sends `ConfirmImport` under it. A resend under the same id is answered with the first receipt.
   */
  readonly confirm: (input: {
    readonly importId: ImportId
    readonly actor: Member
    readonly commandId: ConfirmId
    readonly seen: number
    readonly shown: string
  }) => Effect.Effect<void, ConfirmRefused>
  /**
   * Records that the confirm's items are written (`MarkItemsWritten`, under the plan's id), as today's D1 batch
   * counted them: the items it created and replaced, and the rows it found already there. A bridge: sent by the
   * confirm's endpoint after that batch wrote them, until the confirm's own process writes the items. Where D1's
   * counts are more than the model planned, the model's are sent and both are logged: D1 wins (Benjamin, 2026-11-30).
   */
  readonly itemsWritten: (input: {
    readonly importId: ImportId
    readonly actor: Member
    readonly plan: string
    readonly created: number
    readonly updated: number
    readonly alreadyThere: ReadonlyArray<RowId>
  }) => Effect.Effect<void>
  /**
   * The plan of the confirm the model holds standing and not yet written, if any: one whose items today's batch
   * failed to write after the model recorded it. A bridge, read when the model holds closed an import D1 holds open.
   */
  readonly unwrittenPlan: (input: { readonly importId: ImportId }) => Effect.Effect<O.Option<string>>
  /** Sends `TakeBackImport` with what D1 counts of the changed items, under the press's id. */
  readonly takeBack: (input: {
    readonly importId: ImportId
    readonly commandId: string
    readonly seen: number
    readonly counts: TakeBackCounts
  }) => Effect.Effect<void, TakeBackRefused>
  /** Sends `ReopenImport` naming the import's last change as the model holds it, under `commandId`. */
  readonly reopen: (input: {
    readonly importId: ImportId
    readonly commandId: string
  }) => Effect.Effect<void, ReopenRefused>
  /** Sends `RemoveImport` under the press's id; `DraftRows` then removes the draft's rows and writes the audit line. */
  readonly remove: (input: {
    readonly importId: ImportId
    readonly commandId: string
    readonly seen: number
  }) => Effect.Effect<void, RemoveRefused>
}

/** The site's client of the import's commands in the catalog's model. */
export class ImportCommands extends Context.Service<ImportCommands, ImportCommandsShape>()(
  "@inventory/catalog-domain/Import/ImportCommands.port/ImportCommands"
) {}
