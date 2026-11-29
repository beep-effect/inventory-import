import { makeTable } from "./support/Table.twin.ts"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { makeBox } from "../src/internal/TableSearch.atoms.ts"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const searchBox = () => {
  const held = makeTable({ features: dataTableFeatures, data: [], columns: [] })
  const { globalFilter } = held.atoms
  const setGlobalFilter = vi.fn()
  const registry = AtomRegistry.make()
  const box = makeBox({ fieldId: "search", table: { atoms: { globalFilter }, setGlobalFilter } }, registry)
  registry.mount(box.shown)
  registry.mount(box.asks)
  return {
    box,
    publish: held.setGlobalFilter,
    setGlobalFilter,
    shown: () => registry.get(box.shown),
    dispose: () => registry.dispose()
  }
}

it("shows the raw spelling immediately and discards an ask superseded by the table", () => {
  const { box, publish, setGlobalFilter, shown, dispose } = searchBox()
  box.type("  brass  ")
  expect(shown()).toMatchObject({ draft: "  brass  ", waiting: true })
  vi.advanceTimersByTime(150)
  publish("steel")
  vi.advanceTimersByTime(150)
  expect(shown()).toMatchObject({ draft: "steel", waiting: false })
  expect(setGlobalFilter).toHaveBeenCalledTimes(0)
  dispose()
})

it("asks once for the trimmed search after the pause", () => {
  const { box, setGlobalFilter, shown, dispose } = searchBox()
  box.type("  brass  ")
  vi.advanceTimersByTime(299)
  expect(setGlobalFilter).toHaveBeenCalledTimes(0)
  vi.advanceTimersByTime(1)
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("brass")
  expect(shown().waiting).toBe(false)
  dispose()
})
