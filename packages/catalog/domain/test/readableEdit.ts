/**
 * A second question for the prover when arbitrary text cannot reproduce a broken edit.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

// Prove resolves package names through node_modules. Follow the relative files in the mutant's own
// copy, just as Item.aggregate.ts does, so it reads the same command and guards that Vitest runs.
import * as ItemState from "../src/Item/Item.state.ts"
import * as Rule from "../src/Item/Item.transition.ts"
import { itemKeyOf } from "../src/Item/ItemText.schema.ts"
import * as EditItem from "../src/Item/commands/EditItem.command.ts"
import * as ItemEdited from "../src/Item/events/ItemEdited.event.ts"

/** The stored item as a literal so the solver can use it without interpreting the JSON codec. */
export const stored =
  '{"sku":"BLT-0042","tags":[],"dimensions":null,"vendors":[],"name":"Steel bolt","description":null,"category":"Components","uom":"EA","unitCost":"1","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"firstReceivedOn":null}'

/** The same editable fields, without the SKU or the import-only fields. */
export const submitted =
  '{"name":"Steel bolt","description":null,"category":"Components","uom":"EA","unitCost":"1","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"firstReceivedOn":null}'

/**
 * The real edit and fold with two of the real rules, restricted to one readable pair of records.
 * Versions and aisles remain symbolic. A different aisle makes the stale edit a change, while the
 * same aisle permits the solver to exhibit an exact retry. The unrestricted Item proof runs first.
 */
export class ReadableEdit extends Domain.Aggregate("ReadableEdit", {
  id: S.String,
  state: ItemState.State,
  initial: ItemState.Absent.make({ status: "Absent" }),
  commands: [EditItem.Command],
  keyOf: (cmd) => itemKeyOf(cmd),
  decide: { EditItem: EditItem.decide },
  evolve: { ItemEdited: ItemEdited.evolve },
  transitions: {
    AnEditIsOnlyOfAStoredItemOnTheVersionItNames: (step) =>
      !ItemState.guards.Stored(step.before) ||
      step.command.sku !== "BLT-0042" ||
      step.before.fields !== stored ||
      step.command.values !== submitted ||
      Rule.AnEditIsOnlyOfAStoredItemOnTheVersionItNames(step),
    AnEditThatChangesNothingRecordsNothing: (step) =>
      !ItemState.guards.Stored(step.before) ||
      step.command.sku !== "BLT-0042" ||
      step.before.fields !== stored ||
      step.command.values !== submitted ||
      Rule.AnEditThatChangesNothingRecordsNothing(step)
  }
}) {}
