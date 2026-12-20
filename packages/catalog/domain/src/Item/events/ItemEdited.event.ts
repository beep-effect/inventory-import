/**
 * One event of the item, and what it makes of an item.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { absentAsNone } from "@beep/schema/Wire"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as ItemState from "../Item.state.ts"
import { Aisle, Fields, Version } from "../ItemText.schema.ts"
import { EditAudit } from "../values/EditAudit.value.ts"

/**
 * A person changed the stored item by hand
 *
 * **Details**
 *
 * A person changed the stored item by hand: the record and the aisle label it holds now, and the version the edit
 * made. It carries nothing of what was there before: an edit is not taken back, and an import that created or
 * replaced the item can no longer take its own change back once the item is on the edit's version. `by` is a member's
 * id, never a name. Older edits omit `audit` because their Activity lines were written separately.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemEdited",
  {
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    aisle: Aisle.pipe(S.annotateKey({ description: "Where on the floor it is kept now; empty for nowhere said" })),
    version: Version.pipe(S.annotateKey({ description: "The id of this edit, which the record's version becomes" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made the edit" })),
    audit: EditAudit.pipe(absentAsNone({ description: "Attribution when the projection writes the Activity line" }))
  },
  $I.named("ItemEdited", { description: "A person changed the stored item by hand" })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * Gives a stored item the event's record, aisle label and version, keeping whose it is and who created it; any other
 * state is left as it was.
 *
 * **Example** (Edit the record and preserve its creator)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemEdited.event"
 * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
 *
 * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
 * const event = Event.make({ fields: '{"sku":"BOLT","name":"Steel bolt"}', aisle: "A-12", version: "e1", by: "lee", audit: O.none() })
 * const after = evolve(before, event)
 *
 * ItemState.guards.Stored(after) && after.version // => "e1"
 * ItemState.guards.Stored(after) && after.aisle // => "A-12"
 * ItemState.guards.Stored(after) && after.createdBy // => "ana"
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy<ItemState.State, Event>(ItemState.withEdit)
