/**
 * New suggestions for one import and the audit line of the request that made them: stored together or not at all.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Activity } from "@inventory/kernel/Activity"

import { $I } from "../../internal/identity.ts"

/** New suggestions for one import and the audit line of the request that made them: stored together or not at all. */
export class StoreSuggestions extends S.Opaque<StoreSuggestions, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    suggestions: S.Array(Suggestion).pipe(
      S.annotateKey({ description: "The suggestions to store, each with its id already made" })
    ),
    audit: Activity.pipe(S.annotateKey({ description: '"Asked for suggestions", written in the same batch' }))
  }).pipe($I.annotate("StoreSuggestions", { description: "New suggestions for an import, with their audit line" }))
) {}
/** `StoreSuggestions` on the wire. */
export declare namespace StoreSuggestions {
  export interface Encoded {
    readonly draft: string
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
    readonly audit: {
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly actorName: string
      readonly action: string
      readonly detail: string
      readonly agent: string | null
      readonly reference: string | null
      readonly createdAt: string
    }
  }
}
