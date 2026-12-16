/** @packageDocumentation */

import { expect, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Capitals } from "./03-a-schemas-own-guards/Code.aggregate.ts"
import { MarkEvent, OptionalPair, Pair, Whatever, Whole } from "./03-a-schemas-own-guards/Exact.aggregate.ts"
import { Name, TicketCommand, TicketEvent, TicketState } from "./03-a-schemas-own-guards/Ticket.aggregate.ts"
import { IntegerTuple } from "./03-a-schemas-own-guards/TupleGuard.aggregate.ts"
import { Anything, JustBelowOne, Sized, WholeOrOne } from "./03-a-schemas-own-guards/Unread.aggregate.ts"
import { CounterState } from "./04-a-rule-by-its-name/Counter.model.ts"
import { TallyState } from "./04-a-rule-by-its-name/Tally.rules.ts"
import { Enclosure } from "./05-a-structs-defaults/Clocked.aggregate.ts"
import { Marks } from "./05-a-structs-defaults/Listed.aggregate.ts"
import { MeterState } from "./05-a-structs-defaults/Meter.aggregate.ts"

it("generated ticket states satisfy their schema", () => {
  new TestSchema.Asserts(TicketState).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated meter states satisfy their schema", () => {
  new TestSchema.Asserts(MeterState).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated tally states satisfy their schema", () => {
  new TestSchema.Asserts(TallyState).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated meter enclosures satisfy their schema", () => {
  new TestSchema.Asserts(Enclosure).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Whole values satisfy their schema", () => {
  new TestSchema.Asserts(Whole).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Pair values satisfy their schema", () => {
  new TestSchema.Asserts(Pair).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated MarkEvent values satisfy their schema", () => {
  new TestSchema.Asserts(MarkEvent).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated OptionalPair values satisfy their schema", () => {
  new TestSchema.Asserts(OptionalPair).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Capitals values satisfy their schema", () => {
  new TestSchema.Asserts(Capitals).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Name values satisfy their schema", () => {
  new TestSchema.Asserts(Name).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated TicketEvent values satisfy their schema", () => {
  new TestSchema.Asserts(TicketEvent).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated TicketCommand values satisfy their schema", () => {
  new TestSchema.Asserts(TicketCommand).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated WholeOrOne values satisfy their schema", () => {
  new TestSchema.Asserts(WholeOrOne).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated JustBelowOne values satisfy their schema", () => {
  new TestSchema.Asserts(JustBelowOne).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Anything values satisfy their schema", () => {
  new TestSchema.Asserts(Anything).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated CounterState values satisfy their schema", () => {
  new TestSchema.Asserts(CounterState).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Sized values satisfy their schema", () => {
  new TestSchema.Asserts(Sized).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Whatever values satisfy their schema", () => {
  new TestSchema.Asserts(Whatever).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated Marks values satisfy their schema", () => {
  new TestSchema.Asserts(Marks).arbitrary().verifyGeneration({ runs: 100 })
})

it("generated IntegerTuple values satisfy their schema", () => {
  new TestSchema.Asserts(IntegerTuple).arbitrary().verifyGeneration({ runs: 100 })
})

it("describes the person who closed a ticket", () => {
  expect(S.resolveAnnotationsKey(TicketState.cases.Closed.fields.by)?.description).toBe(
    "The person who closed the ticket"
  )
})
