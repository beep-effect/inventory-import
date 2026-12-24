/**
 * New suggestions for one import and the audit line of the request that made them: stored together or not at all.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"

import { $I } from "../../internal/identity.ts"

/**
 * New suggestions for an import, with their audit line
 *
 * **Details**
 *
 * New suggestions for one import and the audit line of the request that made them: stored together or not at all.
 *
 * @see {@link StoreSuggestions.Encoded} for fields such as `draft` and `suggestions`
 * @category models
 */
export class StoreSuggestions extends S.Opaque<StoreSuggestions, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    suggestions: S.Array(Suggestion).pipe(
      S.annotateKey({ description: "The suggestions to store, each with its id already made" })
    ),
    fact: ActivityFact.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    audit: Activity.pipe(S.annotateKey({ description: '"AskedForSuggestions", written in the same batch' }))
  }).pipe($I.annotate("StoreSuggestions", { description: "New suggestions for an import, with their audit line" }))
) {}
export declare namespace StoreSuggestions {
  /**
   * The `StoreSuggestions` shape as it is encoded.
   *
   * @see {@link StoreSuggestions} for the schema that checks fields such as `draft` and `suggestions`
   * @category models
   */
  export interface Encoded {
    readonly draft: string
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
    readonly fact?: ActivityFact.Encoded
    readonly audit: {
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly actorName: string
      readonly action: string
      readonly actionLabel?: string
      readonly detail: string
      readonly agent: string | null
      readonly operator: string | null
      readonly reference: string | null
      readonly createdAt: string
    }
  }
}
