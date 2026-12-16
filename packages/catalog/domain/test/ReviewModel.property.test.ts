/**
 * What every schema and every declaration of the review's model owes. A generator can be made from each named schema
 * and gives only values the schema accepts (the schema-first standard): that fails for a schema whose checks no
 * generator can meet, or whose own generator disagrees with it, and says nothing of what the bounds are, since the
 * generator is made from the same checks. So the bounds a rule or a comment leans on are stated once more as values
 * that must be refused. That every declaration says in words what it is, is `Annotations.test.ts`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { DraftWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import * as GroupState from "@inventory/catalog-domain/Group/Group.state"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { Columns } from "@inventory/catalog-domain/Import/values/Columns.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import * as RowState from "@inventory/catalog-domain/Row/Row.state"
import { Change } from "@inventory/catalog-domain/values/Change.value"
import { Flags } from "@inventory/catalog-domain/values/Flags.value"
import { Label } from "@inventory/catalog-domain/values/Label.value"
import { Level } from "@inventory/catalog-domain/values/Level.value"
import { Patch } from "@inventory/catalog-domain/values/Patch.value"
import { Rows } from "@inventory/catalog-domain/values/Rows.value"
import { Step } from "@inventory/catalog-domain/values/Step.value"

describe("generates only valid values", () => {
  it.prop("Step", [Arbitrary.schema(Step)], ([value]) => {
    expect(Step.is(value)).toBe(true)
  })
  it.prop("Change", [Arbitrary.schema(Change)], ([value]) => {
    expect(Change.is(value)).toBe(true)
  })
  it.prop("Columns", [Arbitrary.schema(Columns)], ([value]) => {
    expect(Columns.is(value)).toBe(true)
  })
  it.prop("Flags", [Arbitrary.schema(Flags)], ([value]) => {
    expect(Flags.is(value)).toBe(true)
  })
  it.prop("Rows", [Arbitrary.schema(Rows)], ([value]) => {
    expect(Rows.is(value)).toBe(true)
  })
  it.prop("Patch", [Arbitrary.schema(Patch)], ([value]) => {
    expect(Patch.is(value)).toBe(true)
  })
  it.prop("Label", [Arbitrary.schema(Label)], ([value]) => {
    expect(Label.is(value)).toBe(true)
  })
  it.prop("Actor", [Arbitrary.schema(Actor)], ([value]) => {
    expect(Actor.is(value)).toBe(true)
  })
  it.prop("Level", [Arbitrary.schema(Level)], ([value]) => {
    expect(Level.is(value)).toBe(true)
  })
  it.prop("RowState", [Arbitrary.schema(RowState.State)], ([value]) => {
    expect(RowState.State.is(value)).toBe(true)
  })
  it.prop("GroupState", [Arbitrary.schema(GroupState.State)], ([value]) => {
    expect(GroupState.State.is(value)).toBe(true)
  })
  it.prop("ImportState", [Arbitrary.schema(ImportState.State)], ([value]) => {
    expect(ImportState.State.is(value)).toBe(true)
  })
  it.prop("ItemRowWrite", [Arbitrary.schema(ItemRowWrite)], ([value]) => {
    expect(ItemRowWrite.is(value)).toBe(true)
  })
  it.prop("DraftWrite", [Arbitrary.schema(DraftWrite)], ([value]) => {
    expect(DraftWrite.is(value)).toBe(true)
  })
})

describe("refuses what its bounds say", () => {
  it("a step is never empty and at most 64 characters", () => {
    expect(Step.is("")).toBe(false)
    expect(Step.is(Str.repeat(64)("s"))).toBe(true)
    expect(Step.is(Str.repeat(65)("s"))).toBe(false)
  })
  it("a group names at least one row, in at most a million characters", () => {
    expect(Rows.is("")).toBe(false)
    expect(Rows.is(Str.repeat(1_000_000)("r"))).toBe(true)
    expect(Rows.is(Str.repeat(1_000_001)("r"))).toBe(false)
  })
  it("the ids of 50,000 items at their longest fit in one group", () => {
    // "row-1234567.1234" is the longest id the contract's `RowId` allows: 16 characters.
    const longest = `[${A.join(
      A.makeBy(50_000, () => '"row-1234567.1234"'),
      ","
    )}]`
    expect(longest.length).toBe(950_001)
    expect(Rows.is(longest)).toBe(true)
  })
  it("a decision's text, a patch, a label and a match's columns are bounded", () => {
    expect(Flags.is(Str.repeat(600_001)("f"))).toBe(false)
    expect(Patch.is(Str.repeat(10_001)("p"))).toBe(false)
    expect(Label.is(Str.repeat(201)("l"))).toBe(false)
    expect(Columns.is(Str.repeat(10_001)("c"))).toBe(false)
  })
  it("a change is a whole number", () => {
    expect(Change.is(1.5)).toBe(false)
  })
})
