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

/**
 * Mirror accepted edits and identify the take-back presses whose original lines survive.
 *
 * @category services
 */
export interface LegacyMemoryShape {
  readonly mirror: (edits: ReadonlyArray<ItemRowWrite.Edited>) => Effect.Effect<void>
  readonly originalLines: (organizationId: string) => Effect.Effect<HashSet.HashSet<string>>
}

/**
 * Access to the catalog twin's records while the two sets of stores coexist.
 *
 * @category services
 */
export class LegacyMemory extends Context.Service<LegacyMemory, LegacyMemoryShape>()($I.id("LegacyMemory")) {}
