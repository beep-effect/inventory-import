/**
 * The two links from the model's memory projections to a legacy catalog when a test supplies both.
 * A standalone projection has no legacy rows or historical lines.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as HashSet from "effect/HashSet"

import { $I } from "../internal/identity.ts"
import type { ItemRowWrite } from "./values/ItemRowWrite.value.ts"
import type { ItemRowsState } from "./values/ItemRowsState.value.ts"

/**
 * Hand over the model's rows as a batch left them, with the edits it accepted, and identify the take-back presses
 * whose original lines survive.
 *
 * **Details**
 *
 * An edit changes the legacy item at once where there is one. The rows are kept for an item the model created and the
 * legacy catalog does not hold yet: its confirm reads them when it writes the item.
 *
 * @category services
 */
export interface LegacyMemoryShape {
  readonly mirror: (batch: {
    readonly rows: ItemRowsState
    readonly edits: ReadonlyArray<ItemRowWrite.Edited>
  }) => Effect.Effect<void>
  readonly originalLines: (organizationId: string) => Effect.Effect<HashSet.HashSet<string>>
}

/**
 * Access to the catalog twin's records while the two sets of stores coexist.
 *
 * @category services
 */
export class LegacyMemory extends Context.Service<LegacyMemory, LegacyMemoryShape>()($I.id("LegacyMemory")) {}
