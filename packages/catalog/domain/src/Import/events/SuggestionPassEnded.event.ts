/**
 * The end of a pass that worked out suggestions for an import, and what it makes of the import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"

/**
 * A pass that worked out suggestions ended; the import can be asked again
 *
 * **Details**
 *
 * `pass` is the number of the suggestion whose pass ended, `by` the member it ran for, and `outcome` what it did, as
 * the text `PassOutcome` reads: how many suggestions it made, who answered and the lines the person reads. It takes no
 * change number and changes nothing a person decided.
 *
 * @see {@link Event.Encoded} for fields such as `_tag` and `pass`
 * @category models
 */
export class Event extends Domain.Event(
  "SuggestionPassEnded",
  {
    pass: S.Int.annotateKey({ description: "The number of the suggestion whose pass ended" }),
    by: S.String.annotateKey({ description: "The member the pass ran for" }),
    outcome: S.String.annotateKey({ description: "What the pass did, as the text `PassOutcome` reads" })
  },
  $I.named("SuggestionPassEnded", {
    description: "A pass that worked out suggestions ended; the import can be asked again"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace Event {
  /**
   * The `Event` shape as it is encoded.
   *
   * @see {@link Event} for the schema that checks fields such as `_tag` and `pass`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SuggestionPassEnded"
    readonly pass: number
    readonly by: string
    readonly outcome: string
  }
}

/**
 * Marks no pass as running on an open import and keeps what the ended one did; any other state is left as it was.
 *
 * **Example** (End a pass)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
 * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const asked = SuggestionRecorded.evolve(open, SuggestionRecorded.Event.make({ by: "ana", agent: O.none(), pass: 1 }))
 * const ended = SuggestionPassEnded.evolve(asked, SuggestionPassEnded.Event.make({ pass: 1, by: "ana", outcome: "{}" }))
 *
 * ImportState.suggesting(asked) // => true
 * ImportState.suggesting(ended) // => false
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s) ? ImportState.Open.make(Struct.assign(s, { passAt: 0, lastPass: e.outcome })) : s
)
