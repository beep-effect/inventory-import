/**
 * An event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OperatorField } from "../../Actor/Actor.context.ts"
import { $I } from "../../internal/identity.ts"
import { Step } from "../../values/Step.value.ts"
import * as ImportState from "../Import.state.ts"
import { actToken } from "../values/WithdrawnActs.value.ts"

/**
 * A member withdrew one of their own choices: the import takes no copy of it that arrives later
 *
 * **Details**
 *
 * `step` is the choice's and `by` is the member who sent the withdrawal and the choice. It takes no change number: it
 * changes no row and no column, so no screen has to receive it.
 *
 * @see {@link Event.Encoded} for fields such as `_tag` and `step`
 * @category models
 */
export class Event extends Domain.Event(
  "ActWithdrawn",
  {
    step: Step,
    by: S.String.annotateKey({ description: "The member whose choice it is, who withdrew it" }),
    operator: OperatorField
  },
  $I.named("ActWithdrawn", {
    description: "A member withdrew one of their own choices: the import takes no copy of it that arrives later"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace Event {
  /**
   * The `Event` shape as it is encoded.
   *
   * @see {@link Event} for the schema that checks fields such as `_tag` and `step`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ActWithdrawn"
    readonly step: Step.Encoded
    readonly by: string
    readonly operator?: string
  }
}

/**
 * Adds the choice to those an open import no longer takes; any other state is left as it was.
 *
 * **Example** (Withdraw a choice)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ActWithdrawn.event"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
 * const after = evolve(before, Event.make({ step: "s-1", by: "ana", operator: "" }))
 *
 * ImportState.guards.Open(after) && after.withdrawn // => "|act:ana/s-1|"
 * ImportState.guards.Open(after) && after.changes // => 0
 * ```
 *
 * @category combinators
 */
export const evolve = ImportState.whileOpen((s, e: Event) =>
  ImportState.Open.make(Struct.assign(s, { withdrawn: s.withdrawn + actToken(e) }))
)
