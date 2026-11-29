/** @packageDocumentation */

import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"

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

it.prop("generated ticket states satisfy their schema", [Arbitrary.schema(TicketState)], ([ticket]) => {
  expect(S.is(TicketState)(ticket)).toBe(true)
})

it.prop("generated meter states satisfy their schema", [Arbitrary.schema(MeterState)], ([meter]) => {
  expect(S.is(MeterState)(meter)).toBe(true)
})

it.prop("generated tally states satisfy their schema", [Arbitrary.schema(TallyState)], ([tally]) => {
  expect(S.is(TallyState)(tally)).toBe(true)
})

it.prop("generated meter enclosures satisfy their schema", [Arbitrary.schema(Enclosure)], ([enclosure]) => {
  expect(S.is(Enclosure)(enclosure)).toBe(true)
})

it.prop("generated Whole values satisfy their schema", [Arbitrary.schema(Whole)], ([value]) => {
  expect(S.is(Whole)(value)).toBe(true)
})

it.prop("generated Pair values satisfy their schema", [Arbitrary.schema(Pair)], ([value]) => {
  expect(S.is(Pair)(value)).toBe(true)
})

it.prop("generated MarkEvent values satisfy their schema", [Arbitrary.schema(MarkEvent)], ([value]) => {
  expect(S.is(MarkEvent)(value)).toBe(true)
})

it.prop("generated OptionalPair values satisfy their schema", [Arbitrary.schema(OptionalPair)], ([value]) => {
  expect(S.is(OptionalPair)(value)).toBe(true)
})

it.prop("generated Capitals values satisfy their schema", [Arbitrary.schema(Capitals)], ([value]) => {
  expect(S.is(Capitals)(value)).toBe(true)
})

it.prop("generated Name values satisfy their schema", [Arbitrary.schema(Name)], ([value]) => {
  expect(S.is(Name)(value)).toBe(true)
})

it.prop("generated TicketEvent values satisfy their schema", [Arbitrary.schema(TicketEvent)], ([value]) => {
  expect(S.is(TicketEvent)(value)).toBe(true)
})

it.prop("generated TicketCommand values satisfy their schema", [Arbitrary.schema(TicketCommand)], ([value]) => {
  expect(S.is(TicketCommand)(value)).toBe(true)
})

it.prop("generated WholeOrOne values satisfy their schema", [Arbitrary.schema(WholeOrOne)], ([value]) => {
  expect(S.is(WholeOrOne)(value)).toBe(true)
})

it.prop("generated JustBelowOne values satisfy their schema", [Arbitrary.schema(JustBelowOne)], ([value]) => {
  expect(S.is(JustBelowOne)(value)).toBe(true)
})

it.prop("generated Anything values satisfy their schema", [Arbitrary.schema(Anything)], ([value]) => {
  expect(S.is(Anything)(value)).toBe(true)
})

it.prop("generated CounterState values satisfy their schema", [Arbitrary.schema(CounterState)], ([value]) => {
  expect(S.is(CounterState)(value)).toBe(true)
})

it.prop("generated Sized values satisfy their schema", [Arbitrary.schema(Sized)], ([value]) => {
  expect(S.is(Sized)(value)).toBe(true)
})

it.prop("generated Whatever values satisfy their schema", [Arbitrary.schema(Whatever)], ([value]) => {
  expect(S.is(Whatever)(value)).toBe(true)
})

it.prop("generated Marks values satisfy their schema", [Arbitrary.schema(Marks)], ([value]) => {
  expect(S.is(Marks)(value)).toBe(true)
})

it.prop("generated IntegerTuple values satisfy their schema", [Arbitrary.schema(IntegerTuple)], ([value]) => {
  expect(S.is(IntegerTuple)(value)).toBe(true)
})

it("describes the person who closed a ticket", () => {
  expect(S.resolveAnnotationsKey(TicketState.cases.Closed.fields.by)?.description).toBe(
    "The person who closed the ticket"
  )
})
