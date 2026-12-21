/**
 * The prover treats the record merge as a pure function. Exercise its codecs and the actual decision together.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { UnknownValue } from "@beep/schema/Wire"

import { maxDescriptionLength } from "@inventory/catalog-contract/Item/Item.read"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
import {
  canMergeItemValues,
  editVersion,
  mergeItemValues,
  sameItemValues
} from "@inventory/catalog-domain/Item/ItemEdit.rules"
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { CreateVersion } from "@inventory/catalog-domain/Item/values/CreateVersion.value"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemValues } from "@inventory/catalog-domain/Item/values/ItemValues.value"

import { valuesOf } from "./support.ts"

const editor = Actor.make({
  organizationId: "prairie",
  memberId: "dana",
  name: "Dana",
  operator: "Casey Operator",
  role: "editor",
  agent: O.none()
})
const press = { version: 1, commandId: Str.repeat(20)("confirm/2/0") }
const target = { organizationId: editor.organizationId, sku: "BLT-0042", expect: "v1", aisle: "A-12" }
const imported = ["sku", "tags", "dimensions", "vendors"] as const
// Compared as values: a cost read back from its digits is the same cost in another scale (10 is 1e1 when drawn).
const sameImported = S.toEquivalence(S.Struct(Struct.pick(ItemFields.fields, imported)))

it("distinguishes positions when long press ids share a prefix and bounds the largest position", () => {
  const last = editVersion({ commandId: press.commandId + "a", version: 9007199254740991 })
  const previous = editVersion({ commandId: press.commandId + "b", version: 9007199254740990 })
  expect(last).not.toBe(previous)
  expect(last.length).toBeLessThanOrEqual(64)
  expect(S.decodeUnknownOption(CreateVersion)(last)).toEqual(O.none())
})

it.effect.prop(
  "an edit preserves the imported SKU, tags, dimensions and vendors as well as the creator and organization",
  { item: ItemFields.toWrite, edit: ItemValues, commandId: S.String },
  Effect.fnUntraced(function* ({
    item,
    edit,
    commandId
  }): Effect.fn.Return<void, S.SchemaError | NotPermitted | ItemNotFound | EditItem.ItemChanged> {
    const fields = yield* ItemFields.WriteFromJson.encodeEffect(item)
    const before = ItemState.Stored.make({
      organizationId: target.organizationId,
      createdBy: "ana",
      fields,
      version: "v1"
    })
    const values = yield* ItemValues.FromJson.encodeEffect(edit)
    // Even if every record value matches, moving the item from no aisle always records one event.
    const command = EditItem.Command.make({ ...target, sku: item.sku, values })
    const request = { version: 1, commandId: commandId + press.commandId }
    const events = yield* EditItem.decide(before, command, request).pipe(Effect.provideService(CurrentActor, editor))
    expect(events).toHaveLength(1)
    const event = yield* Effect.fromOption(A.head(events)).pipe(Effect.orDie)
    expect(event.version).toBe(`edit/${Str.slice(0, 36)(request.commandId)}@1`)
    expect(event.version).not.toBe(command.expect)
    expect(event.version.length).toBeLessThanOrEqual(64)
    expect(S.decodeUnknownOption(CreateVersion)(event.version)).toEqual(O.none())
    expect(event.by).toBe(editor.memberId)
    expect(event.audit).toEqual(O.some(EditAudit.make({ operator: "Casey Operator" })))
    const after = ItemEdited.evolve(before, event)
    assertTrue(ItemState.guards.Stored(after))
    expect(after.organizationId).toBe(before.organizationId)
    expect(after.createdBy).toBe(before.createdBy)
    expect(after.aisle).toBe(target.aisle)
    const stored = yield* ItemFields.FromJson.decodeEffect(after.fields)
    expect(sameImported(Struct.pick(stored, imported), Struct.pick(item, imported))).toBe(true)
    expect(ItemValues.equivalence(stored, edit)).toBe(true)
    const retry = yield* EditItem.decide(after, command, request).pipe(Effect.provideService(CurrentActor, editor))
    expect(retry).toEqual([])
    expect(EditItem.reply(after, events)).toEqual({ wrote: true, version: event.version })
    expect(EditItem.reply(after, retry)).toEqual({ wrote: false, version: event.version })
  })
)

const valid = valuesOf({ name: "Bolt", quantityOnHand: 4, unitCost: "1.5" })

const validCommand = EditItem.Command.make({ ...target, values: valid })

it.each([
  { fields: "", values: "" },
  { fields: "{}", values: valid }
])("an unreadable record cannot match or produce a write ($fields)", (input) => {
  expect(sameItemValues(input)).toBe(false)
  expect(canMergeItemValues(input)).toBe(false)
  expect(mergeItemValues(input)).toBe("")
})

it.effect.each([
  { field: "name", value: "" },
  { field: "name", value: "   " },
  { field: "description", value: Str.repeat("x", maxDescriptionLength + 1) },
  { field: "quantityOnHand", value: -1 },
  { field: "reorderPoint", value: -1 },
  { field: "unitCost", value: "-1" }
])(
  "refuses a malformed $field at command decoding and names the box",
  Effect.fnUntraced(function* ({ field, value }): Effect.fn.Return<void, S.SchemaError> {
    const edit = yield* S.decodeEffect(S.fromJsonString(S.Record(S.String, S.Unknown)))(valid)
    const values = yield* UnknownValue.FromJson.encodeEffect({ ...edit, [field]: value })
    const error = yield* EditItem.Command.decodeEffect(Struct.assign(validCommand, { values })).pipe(
      Effect.flip,
      Effect.orDie
    )
    expect(error.message).toContain(field)
  })
)

it.effect(
  "decoding trims the name, normalizes the cost and drops attempted replacements of import fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const edit = yield* S.decodeEffect(S.fromJsonString(S.Record(S.String, S.Unknown)))(valid)
    const values = yield* UnknownValue.FromJson.encodeEffect({
      ...edit,
      name: "  Bolt  ",
      unitCost: "1.50",
      sku: "BAD-9999",
      dimensions: null,
      tags: ["new"],
      vendors: []
    })
    const command = yield* EditItem.Command.decodeEffect(Struct.assign(validCommand, { values }))
    expect(command.values).toBe(valid)
  })
)

it.effect(
  "a write normalizes legacy tags and cannot persist two preferred vendors",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    S.SchemaError | NotPermitted | ItemNotFound | EditItem.ItemChanged
  > {
    const edit = yield* S.decodeEffect(S.fromJsonString(S.Record(S.String, S.Unknown)))(valid)
    const preferred = { vendorName: "Acme", vendorSku: null, unitCost: "4.1", leadTimeDays: null, isPreferred: true }
    const legacy = {
      ...edit,
      name: "Old bolt",
      sku: target.sku,
      tags: ["Metal", " METAL ", "", "Bolt"],
      dimensions: null,
      vendors: [preferred]
    }
    const legacyFields = yield* UnknownValue.FromJson.encodeEffect(legacy)
    const before = ItemState.Stored.make({
      organizationId: editor.organizationId,
      createdBy: "ana",
      version: target.expect,
      fields: legacyFields
    })
    const command = validCommand
    const events = yield* EditItem.decide(before, command, press).pipe(Effect.provideService(CurrentActor, editor))
    const event = yield* Effect.fromOption(A.head(events)).pipe(Effect.orDie)
    const record = yield* ItemFields.FromJson.decodeEffect(event.fields)
    expect(record.tags).toEqual(["metal", "bolt"])
    expect(event.fields).not.toContain("METAL")
    const fields = yield* UnknownValue.FromJson.encodeEffect({
      ...legacy,
      vendors: [preferred, { ...preferred, vendorName: "Second" }]
    })
    const invalid = ItemState.Stored.make(Struct.assign(before, { fields }))
    const stale = EditItem.Command.make(Struct.assign(command, { expect: "previous" }))
    const conflict = yield* EditItem.decide(invalid, stale, press).pipe(
      Effect.provideService(CurrentActor, editor),
      Effect.result
    )
    const expected = EditItem.ItemChanged.make({ fields, aisle: invalid.aisle, version: target.expect })
    assertFailure(conflict, expected)
    const result = yield* EditItem.decide(invalid, command, press).pipe(
      Effect.provideService(CurrentActor, editor),
      Effect.result
    )
    assertFailure(result, expected)
  })
)
