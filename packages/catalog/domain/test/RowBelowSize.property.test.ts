/**
 * Checks sealed history lengths across event folds, at the cut-off, and when decoding older row snapshots.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as RowState from "@inventory/catalog-domain/Row/Row.state"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
import { CUT, MOST_BELOW } from "@inventory/catalog-domain/values/Below.value"
import { noLevel, seal } from "@inventory/catalog-domain/values/Level.value"

const untouched = RowState.Untouched.make({ undone: noUndo })

const decided = ({ change, by }: { readonly change: number; readonly by: string }): RowDecided.Event =>
  RowDecided.Event.make({
    importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
    organizationId: "org-1",
    change,
    by,
    step: "s-1",
    flags: "{}",
    madeOn: 1,
    label: "Keep"
  })

const undone = ({ change, below }: { readonly change: number; readonly below: string }): StepUndone.Event =>
  StepUndone.Event.make({ next: noLevel, below, undo: change, step: "s-2", by: "ana" })

it.prop(
  "belowSize is below's length after every event",
  { acts: S.Array(S.Struct({ undo: S.Boolean, by: S.String, below: S.String })) },
  ({ acts }) => {
    A.reduce(
      acts,
      { state: untouched, depth: 0 },
      (prior: { readonly state: RowState.State; readonly depth: number }, act, index) => {
        const event = { ...act, change: index + 1 }
        const depth = act.undo ? Math.max(0, prior.depth - 1) : Math.min(2, prior.depth + 1)
        const state = act.undo
          ? StepUndone.evolve(prior.state, undone(event))
          : RowDecided.evolve(prior.state, decided(event))
        if (depth > 0) {
          assertTrue(RowState.guards.Decided(state))
          expect(state.belowSize).toBe(state.below.length)
        } else {
          expect(RowState.guards.Decided(state)).toBe(false)
        }
        return { state, depth }
      }
    )
  },
  { arbitrary: { runs: 1000 } }
)

it("restores the older decision and the exact length of the text under it", () => {
  const first = RowDecided.evolve(untouched, decided({ change: 1, by: "ana" }))
  const second = RowDecided.evolve(first, decided({ change: 2, by: "dana" }))
  const below = "kept 🧰"
  const restored = StepUndone.evolve(second, undone({ change: 2, below }))
  assertTrue(RowState.guards.Decided(restored))
  expect([restored.change, restored.by, restored.below, restored.belowSize]).toEqual([1, "ana", below, below.length])
})

it("keeps history at MOST_BELOW and cuts history past it", () => {
  const long = Str.repeat(MOST_BELOW)("x")
  const deep = A.reduce([1, 2, 3], untouched, (state: RowState.State, change) =>
    RowDecided.evolve(state, decided({ change, by: "ana" }))
  )
  expect(RowState.guards.Decided(deep)).toBe(true)
  if (RowState.guards.Decided(deep)) {
    const event = decided({ change: 4, by: "dana" })
    const at = RowDecided.evolve(
      RowState.Decided.make(Struct.assign(deep, { below: long, belowSize: long.length })),
      event
    )
    const past = RowDecided.evolve(
      RowState.Decided.make(Struct.assign(deep, { below: long + "x", belowSize: long.length + 1 })),
      event
    )
    const kept = seal({ level: deep.under, below: long })
    expect(RowState.guards.Decided(at) && at.below).toBe(kept)
    expect(RowState.guards.Decided(past) && past.below).toBe(CUT)
    expect(RowState.guards.Decided(at) && at.belowSize).toBe(kept.length)
    expect(RowState.guards.Decided(past) && past.belowSize).toBe(CUT.length)
  }
})

it.effect("reads a snapshot written before belowSize existed", () => {
  const snapshot = {
    status: "Decided",
    importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
    organizationId: "org-1",
    change: 3,
    by: "ana",
    step: "s-1",
    flags: "{}",
    madeOn: 1,
    label: "Keep",
    under: noLevel,
    below: "🧰",
    undone: noUndo
  } satisfies RowState.Decided.Encoded

  return new TestSchema.Asserts(RowState.State)
    .decoding()
    .succeedEffect(snapshot, RowState.Decided.make({ ...snapshot, belowSize: 2 }))
})
