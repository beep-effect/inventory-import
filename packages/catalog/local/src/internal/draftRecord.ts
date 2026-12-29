/**
 * What the device keeps of a draft that is being shared. The delivery works from it alone, and saves every step in it
 * before the request that step names is sent.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { DatabaseFailure } from "@beep/pglite/Database"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"

import type { Intent, Source } from "../Draft.schema.ts"
import { $I } from "./identity.ts"

/**
 * A draft's file, what was chosen on it and how far each choice has come.
 *
 * @category models
 */
export interface KeptDraft {
  readonly source: Source
  /** What each choice of the record is, found by its id. */
  readonly intents: ReadonlyArray<Intent>
  readonly draft: SharedDraft
}

/**
 * What the record of a shared draft does.
 *
 * @category services
 */
export interface DraftRecordShape {
  /** The draft as it is saved, or none when the device does not have it. */
  readonly read: (draftId: Uuid) => Effect.Effect<O.Option<KeptDraft>, DatabaseFailure>
  /**
   * Saves what `step` makes of the draft as it is saved now, in one transaction. A draft the device no longer has is
   * left alone. When it fails, nothing was saved and nothing may be sent.
   */
  readonly change: (input: {
    readonly draftId: Uuid
    readonly step: (draft: SharedDraft) => SharedDraft
  }) => Effect.Effect<void, DatabaseFailure>
}

/**
 * The saved record of the drafts a device shares.
 *
 * @category services
 */
export class DraftRecord extends Context.Service<DraftRecord, DraftRecordShape>()($I.id("DraftRecord")) {}
