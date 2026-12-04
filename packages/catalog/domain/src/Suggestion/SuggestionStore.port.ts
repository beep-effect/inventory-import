/**
 * Where an import's suggestions are kept, as the suggestions handler asks for it: the stored ones, and storing new
 * ones with their audit line, all or nothing. Who suggested is the handler's; this only keeps them.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { StoreSuggestions } from "./values/StoreSuggestions.value.ts"

/**
 * What the suggestion store does, member by member.
 *
 * @category services
 */
export interface SuggestionStoreShape {
  /** Every suggestion stored for the import, oldest first: what the review is given, on the server and the screen. */
  readonly list: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Look up suggestions scoped to an import)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { SuggestionStoreShape } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
     * import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
     *
     * const program = Effect.gen(function* () {
     *   const service: SuggestionStoreShape = yield* SuggestionStore
     *   return yield* service.list(organizationId)(importId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (organizationId: OrganizationId): (self: ImportId) => Effect.Effect<ReadonlyArray<Suggestion>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Look up suggestions scoped to an import)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import { OrganizationId } from "@inventory/kernel/Ids"
     * import type { SuggestionStoreShape } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
     * import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
     * import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
     *
     * const organizationId = OrganizationId.make("org-1")
     * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
     *
     * const program = Effect.gen(function* () {
     *   const service: SuggestionStoreShape = yield* SuggestionStore
     *   return yield* service.list(importId, organizationId)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(catalogMemory)))
     *
     * after // => []
     * ```
     */
    (self: ImportId, organizationId: OrganizationId): Effect.Effect<ReadonlyArray<Suggestion>, StorageUnavailable>
  }
  /**
   * Stores the suggestions and the audit line in one batch, only while the import is open. A row and field that
   * already has a suggestion keeps it, so a second request stores nothing twice. Answers the ones this write stored.
   */
  readonly store: (write: StoreSuggestions) => Effect.Effect<ReadonlyArray<Suggestion>, StorageUnavailable>
}

/**
 * The suggestions of an import, as stored.
 *
 * @category services
 */
export class SuggestionStore extends Context.Service<SuggestionStore, SuggestionStoreShape>()(
  "@inventory/catalog-domain/Suggestion/SuggestionStore.port/SuggestionStore"
) {}
