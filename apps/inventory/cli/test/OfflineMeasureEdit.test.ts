/**
 * When the measuring command takes one edit as finished. A small document stands for the page: its status line, and a
 * quantity cell that is closed while the page works.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { countWork, editRested, quantityCells } from "../src/commands/OfflineMeasure/PageWatch.task.ts"

const saving = "Saving on this device…"
const choices = (left: number) => `Saved on this device · ${left} choices without an answer from the import`

/** Draws the page as one commit does, and lets it hear of the change. */
const draw = Effect.fnUntraced(function* (input: {
  readonly line: string
  readonly saved: string
  readonly open: boolean
}): Effect.fn.Return<void> {
  const line = document.createElement("div")
  line.setAttribute("role", "status")
  line.textContent = input.line
  const cell = document.createElement("input")
  cell.setAttribute("aria-label", "Quantity on hand for ABC-1")
  cell.defaultValue = input.saved
  cell.disabled = !input.open
  document.body.replaceChildren(line, cell)
  yield* Effect.callback<void>((resume) => queueMicrotask(() => resume(Effect.void)))
})

/** The page before the edit, with the new value typed. Gives one look of the wait. */
const typed = Effect.gen(function* () {
  countWork()
  yield* draw({ line: choices(9), saved: "12", open: true })
  const cell = document.querySelector<HTMLInputElement>(quantityCells)
  if (cell !== null) cell.value = "7001"
  const { spells } = window.offlineWork
  return () => editRested({ cells: quantityCells, nth: 0, spells, value: "7001" })
})

// Breaks when the wait asks for a line that differs from the one before the edit: it then waits for the next answer.
it.effect(
  "ends at the save when an answer brings the old line back between two looks",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const look = yield* typed
    yield* draw({ line: saving, saved: "7001", open: false })
    expect(look()).toBe(false)
    yield* draw({ line: choices(10), saved: "7001", open: true })
    yield* draw({ line: choices(9), saved: "7001", open: true })
    expect(look()).toMatchObject({ status: choices(9) })
  })
)

// Breaks when the first rest after any work ends the wait: the edit's time is then too short.
it.effect(
  "waits on when the page ends other work before the edit is saved",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const look = yield* typed
    yield* draw({ line: saving, saved: "12", open: false })
    yield* draw({ line: choices(8), saved: "12", open: true })
    expect(look()).toBe(false)
    // Breaks when a closed cell counts: it shows the value of a save that has no answer yet.
    yield* draw({ line: choices(8), saved: "7001", open: false })
    expect(look()).toBe(false)
    yield* draw({ line: saving, saved: "7001", open: false })
    yield* draw({ line: choices(9), saved: "7001", open: true })
    expect(look()).toMatchObject({ status: choices(9) })
  })
)

// Breaks when only a look can see the page work: a save shorter than the pause between two looks never ends.
it.effect(
  "ends after a save that no look saw",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const look = yield* typed
    // Breaks when what was typed counts as saved, or when the page need not have worked since.
    expect(look()).toBe(false)
    yield* draw({ line: saving, saved: "7001", open: false })
    yield* draw({ line: choices(10), saved: "7001", open: true })
    expect(look()).toMatchObject({ status: choices(10) })
  })
)

// Breaks when a refused edit is waited for until the command's own limit.
it.effect(
  "ends with what the page says when the edit was not saved",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const look = yield* typed
    yield* draw({ line: saving, saved: "7001", open: false })
    yield* draw({ line: "This device has no room to save.", saved: "7001", open: false })
    expect(look()).toMatchObject({ status: "This device has no room to save." })
  })
)
