/** @packageDocumentation */
import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"
import { TicketState } from "./03-a-schemas-own-guards/Ticket.aggregate.ts"
import { MeterState } from "./05-a-structs-defaults/Meter.aggregate.ts"

it.prop("generated ticket states satisfy their schema", [Arbitrary.schema(TicketState)], ([ticket]) => {
  expect(S.is(TicketState)(ticket)).toBe(true)
})

it.prop("generated meter states satisfy their schema", [Arbitrary.schema(MeterState)], ([meter]) => {
  expect(S.is(MeterState)(meter)).toBe(true)
})
