/**
 * Proves the item's sixteen rules for each of its five commands, for every state and every input: a second create
 * changes nothing; a replace, a restore, a removal and an edit each land only on the version they name; a restore puts
 * back exactly what is named; an edit that changes nothing records nothing, and only an edit changes the aisle label;
 * nothing changes organization or creator. It also says that some state lets each command
 * record, that no event is left to a decision, and that the code did what the prover read. Seconds, in `prove`.
 *
 * The solver treats canMergeItemValues, mergeItemValues and sameItemValues as pure. Its bounded strings need
 * not decode as records, so a concrete edit of a readable record settles EditItem's acceptance when it is unknown.
 * EditItem.property.test.ts checks the stored import-only fields and the requested values.
 *
 * What it does not say: that a valid create, replace, restore, removal or edit is taken. The stories hold that
 * (`Item.story.test.ts`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Struct from "effect/Struct"

import * as Prove from "@alchemy.run/domain/Prove"

import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
import {
  canMergeItemValues,
  editVersion,
  mergeItemValues,
  sameItemValues
} from "@inventory/catalog-domain/Item/ItemEdit.rules"
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"

import * as Rule from "../src/Item/Item.transition.ts"
import { aggregateFailures, standingOf, whatBroke } from "./proving.ts"
import { ReadableEdit, stored, submitted } from "./readableEdit.ts"
import { recordOf, valuesOf } from "./support.ts"

const witnessKey = { organizationId: "prairie", sku: "BLT-0042" }
const witnessValues = { name: "Bolt", unitCost: "1.5", quantityOnHand: 4 }
const witnessState = ItemState.Stored.make({
  organizationId: witnessKey.organizationId,
  createdBy: "ana",
  fields: recordOf({ ...witnessValues, sku: witnessKey.sku }),
  version: "v1"
})
const witnessCommand = EditItem.Command.make({
  ...witnessKey,
  expect: "v1",
  values: valuesOf({ ...witnessValues, name: "Zinc bolt" }),
  aisle: "A-12"
})
const witnessActor = Actor.make({
  organizationId: witnessKey.organizationId,
  memberId: "dana",
  name: "Dana",
  role: "editor",
  agent: O.none()
})

layer(NodeServices.layer)("Item", (it) => {
  it.effect(
    "each of its commands keeps every rule, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Prove.ProveError | Effect.Error<ReturnType<typeof EditItem.decide>>,
      FileSystem.FileSystem | Path.Path
    > {
      const report = yield* Prove.report(Item, {
        opaque: [canMergeItemValues, mergeItemValues, sameItemValues],
        source: new URL("../src/Item/Item.aggregate.ts", import.meta.url)
      })
      const said = whatBroke(Prove.render(report))
      expect(
        A.filter(aggregateFailures(report), (failure) => failure !== "acceptance unknown  EditItem"),
        said
      ).toEqual([])
      // The solver's strings need not read as records, so it may leave EditItem's acceptance unknown. A real edit of a
      // readable record settles it: one event recorded, and only that command's acceptance is excused.
      const recorded = yield* EditItem.decide(witnessState, witnessCommand, { commandId: "witness", version: 1 }).pipe(
        Effect.provideService(CurrentActor, witnessActor)
      )
      expect(recorded.length).toBe(1)
      expect(A.map(recorded, (event) => [event.by, event.audit])).toEqual([
        ["dana", O.some(EditAudit.make({ operator: "" }))]
      ])
      // The sixteen rules, each asked of each of the five commands.
      expect(report.transitions.length, said).toBe(16)
      expect(
        A.every(report.transitions, (rule) => rule.commands.length === 5),
        said
      ).toBe(true)
      // The edit must keep each rule even when the command names a stale version.
      for (const name of [
        "AnEditIsOnlyOfAStoredItemOnTheVersionItNames",
        "AnEditHoldsWhatItSaysOnlyOnTheVersionItNames",
        "AnEditThatChangesNothingRecordsNothing"
      ]) {
        expect(
          A.some(
            report.transitions,
            (rule) =>
              rule.name === name &&
              A.some(rule.commands, (proof) => proof.command === "EditItem" && standingOf(proof.verdict) === "proved")
          ),
          said
        ).toBe(true)
      }
      // Past 4,096 paths the prover proves nothing: a check that adds paths shows here first.
      // EditItem lost four paths when its caller stopped supplying the new version.
      expect(
        A.map(report.commands, (command) => `${command.command} ${command.paths}`),
        said
      ).toEqual(["CreateItem 23", "ReplaceItem 23", "RestoreItem 25", "RemoveItem 21", "EditItem 29"])
      // Every event of the item is recorded by one of its own commands.
      expect(report.outside).toEqual([])
      // Every check of every schema is one the prover reads, so a broken rule comes back with its counterexample.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
    }),
    600_000
  )
  // The mutant runner collects both failed tests. A failed replay must never hide the unrestricted
  // report, and a rule the solver could not decide there still gets a readable counterexample here.
  it.effect(
    "checks the edit and retry rules again with fields that the production codecs can read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const input = { fields: stored, values: submitted }
      expect(canMergeItemValues(input)).toBe(true)
      expect(sameItemValues(input)).toBe(true)
      const replay = yield* Prove.report(ReadableEdit, {
        opaque: [canMergeItemValues, mergeItemValues, sameItemValues],
        source: new URL("./readableEdit.ts", import.meta.url)
      })
      const replayed = whatBroke(Prove.render(replay))
      expect(replay.transitions.length, replayed).toBe(2)
      expect(
        A.filter(aggregateFailures(replay), (failure) => failure !== "acceptance unknown  EditItem"),
        replayed
      ).toEqual([])
    })
  )
})

// Feed the rules the steps a broken decision would take. A predicate which accepts every step would otherwise prove.
it("the edit rules catch a missing version check, a replaced SKU and an event on a retry", () => {
  const key = { organizationId: "prairie", sku: "BLT-0042" }
  const values = { name: "Bolt", unitCost: "1.5", quantityOnHand: 4 }
  const fields = recordOf({ ...values, sku: key.sku })
  const before = ItemState.Stored.make({ organizationId: key.organizationId, createdBy: "ana", fields, version: "v1" })
  const command = EditItem.Command.make({
    ...key,
    expect: "v1",
    values: valuesOf(values),
    aisle: "A-12"
  })
  const event = ItemEdited.Event.make({
    fields,
    aisle: command.aisle,
    version: editVersion({ commandId: "proof", version: 1 }),
    by: "dana",
    audit: O.some(EditAudit.make({ operator: "" }))
  })
  const after = ItemEdited.evolve(before, event)
  const step = { before, command, events: [event], after }
  expect(Rule.AnEditHoldsWhatItSaysOnlyOnTheVersionItNames(step)).toBe(true)
  expect(
    Rule.AnEditIsOnlyOfAStoredItemOnTheVersionItNames({
      ...step,
      command: EditItem.Command.make(Struct.assign(command, { expect: "older" }))
    })
  ).toBe(false)
  const replaced = ItemEdited.Event.make(Struct.assign(event, { fields: recordOf({ ...values, sku: "BAD-9999" }) }))
  expect(
    Rule.AnEditHoldsWhatItSaysOnlyOnTheVersionItNames({
      ...step,
      events: [replaced],
      after: ItemEdited.evolve(before, replaced)
    })
  ).toBe(false)
  expect(Rule.AnEditThatChangesNothingRecordsNothing({ ...step, before: after })).toBe(false)
})
