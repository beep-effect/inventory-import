/**
 * The prover treats the record merge as a pure function. Exercise its codecs and the actual decision together.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Result from "effect/Result"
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
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { ItemValues } from "@inventory/catalog-domain/Item/values/ItemValues.value"

import { valuesOf } from "./support.ts"

const editor = Actor.make({
  organizationId: "prairie",
  memberId: "dana",
  name: "Dana",
  role: "editor",
  agent: O.none()
})
const target = { organizationId: editor.organizationId, sku: "BLT-0042", expect: "v1", version: "e1", aisle: "A-12" }

it.effect.prop(
  "an edit preserves the imported SKU, tags, dimensions and vendors as well as the creator and organization",
  { item: ItemFields.toWrite, edit: ItemValues },
  Effect.fnUntraced(function* ({
    item,
    edit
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
    const events = yield* EditItem.decide(before, command).pipe(Effect.provideService(CurrentActor, editor))
    expect(events).toHaveLength(1)
    const event = yield* Effect.fromOption(A.head(events)).pipe(Effect.orDie)
    const after = ItemEdited.evolve(before, event)
    assertTrue(ItemState.guards.Stored(after))
    expect(after.organizationId).toBe(before.organizationId)
    expect(after.createdBy).toBe(before.createdBy)
    expect(after.aisle).toBe(target.aisle)
    const stored = yield* ItemFields.FromJson.decodeEffect(after.fields)
    const imported = ["sku", "tags", "dimensions", "vendors"] as const
    expect(Struct.pick(stored, imported)).toEqual(Struct.pick(item, imported))
    expect(ItemValues.equivalence(stored, edit)).toBe(true)
    const retry = yield* EditItem.decide(after, command).pipe(Effect.provideService(CurrentActor, editor))
    expect(retry).toEqual([])
  })
)

const valid = valuesOf({ name: "Bolt", quantityOnHand: 4, unitCost: "1.5" })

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
    const error = yield* S.decodeEffect(EditItem.Command)({ _tag: "EditItem", ...target, values }).pipe(Effect.result)
    assertTrue(Result.isFailure(error))
    expect(error.failure.message).toContain(field)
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
    const command = yield* S.decodeEffect(EditItem.Command)({ _tag: "EditItem", ...target, values })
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
    const before = ItemState.Stored.make({
      organizationId: editor.organizationId,
      createdBy: "ana",
      version: target.expect,
      fields: yield* UnknownValue.FromJson.encodeEffect(legacy)
    })
    const command = EditItem.Command.make({ ...target, values: valid })
    const events = yield* EditItem.decide(before, command).pipe(Effect.provideService(CurrentActor, editor))
    const event = yield* Effect.fromOption(A.head(events)).pipe(Effect.orDie)
    const record = yield* ItemFields.FromJson.decodeEffect(event.fields)
    expect(record.tags).toEqual(["metal", "bolt"])
    expect(event.fields).not.toContain("METAL")
    const fields = yield* UnknownValue.FromJson.encodeEffect({
      ...legacy,
      vendors: [preferred, { ...preferred, vendorName: "Second" }]
    })
    const invalid = ItemState.Stored.make({ ...before, fields })
    const stale = EditItem.Command.make({ ...command, expect: "previous" })
    const conflict = yield* EditItem.decide(invalid, stale).pipe(
      Effect.provideService(CurrentActor, editor),
      Effect.result
    )
    assertTrue(Result.isFailure(conflict))
    expect(conflict.failure).toMatchObject({ _tag: "ItemChanged", fields, version: target.expect })
    const result = yield* EditItem.decide(invalid, command).pipe(
      Effect.provideService(CurrentActor, editor),
      Effect.exit
    )
    assertTrue(Exit.isFailure(result))
    expect(Cause.hasDies(result.cause)).toBe(true)
  })
)
