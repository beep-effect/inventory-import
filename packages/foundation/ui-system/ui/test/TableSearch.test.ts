import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest"

import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { makeBox } from "../src/TableSearch.runtime.ts"
import { makeTable } from "./support/Table.twin.ts"

// Atom.debounce uses setTimeout for the typing pause. Advance fake time to publish the search term.
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const searchBox = () => {
  const held = makeTable({ features: dataTableFeatures, data: [], columns: [] })
  const { globalFilter } = held.atoms
  const setGlobalFilter = vi.fn(held.setGlobalFilter)
  const registry = AtomRegistry.make()
  const box = makeBox({ fieldId: "search", table: { atoms: { globalFilter }, setGlobalFilter } }, registry)
  registry.mount(box.shown)
  registry.mount(box.asks)
  return {
    box,
    publish: held.setGlobalFilter,
    setGlobalFilter,
    shown: () => registry.get(box.shown),
    heldSearch: globalFilter.get,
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

it("drops a draft the table superseded, even when the table returns to the search it was typed over", () => {
  const { box, publish, setGlobalFilter, shown, dispose } = searchBox()
  box.type("brass")
  vi.advanceTimersByTime(100)
  publish("steel")
  publish("")
  expect(shown()).toMatchObject({ draft: "", asked: "", waiting: false })
  vi.advanceTimersByTime(300)
  expect(setGlobalFilter).toHaveBeenCalledTimes(0)
  expect(shown()).toMatchObject({ draft: "", asked: "", waiting: false })
  dispose()
})

it("asks once for the trimmed search after the pause", () => {
  const { box, setGlobalFilter, shown, dispose } = searchBox()
  box.type("  brass  ")
  vi.advanceTimersByTime(299)
  expect(setGlobalFilter).toHaveBeenCalledTimes(0)
  vi.advanceTimersByTime(1)
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("brass")
  expect(shown()).toMatchObject({ draft: "  brass  ", asked: "brass", waiting: false })
  dispose()
})

it("waits a full pause after the latest keystroke", () => {
  const { box, setGlobalFilter, shown, dispose } = searchBox()
  onTestFinished(dispose)
  box.type("bra")
  vi.advanceTimersByTime(250)
  box.type("brass")
  expect(shown()).toMatchObject({ draft: "brass", waiting: true })
  vi.advanceTimersByTime(50)
  expect(setGlobalFilter).not.toHaveBeenCalled()
  vi.advanceTimersByTime(249)
  expect(setGlobalFilter).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("brass")
})

it("asks for the trimmed search immediately on Enter and cancels the pending write", () => {
  const { box, setGlobalFilter, shown, dispose } = searchBox()
  box.type("  brass  ")
  box.askNow()
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("brass")
  expect(shown()).toMatchObject({ draft: "  brass  ", asked: "brass", waiting: false })
  vi.advanceTimersByTime(300)
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("brass")
  expect(shown()).toMatchObject({ draft: "  brass  ", waiting: false })
  dispose()
})

it("clears the held search immediately and cancels the pending draft", () => {
  vi.stubGlobal("document", { getElementById: () => null })
  const { box, publish, heldSearch, setGlobalFilter, shown, dispose } = searchBox()
  onTestFinished(() => {
    dispose()
    vi.unstubAllGlobals()
  })
  publish("steel")
  box.type("brass")
  box.clear()
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("")
  expect(heldSearch()).toBe("")
  expect(shown()).toMatchObject({ draft: "", asked: "", waiting: false })
  vi.advanceTimersByTime(300)
  expect(setGlobalFilter).toHaveBeenCalledExactlyOnceWith("")
  expect(shown()).toMatchObject({ draft: "", waiting: false })
})

it("preserves whitespace in the field while searching for an empty string", () => {
  const { box, setGlobalFilter, shown, dispose } = searchBox()
  box.type(" 	 ")
  expect(shown()).toMatchObject({ draft: " 	 ", waiting: false })
  vi.advanceTimersByTime(300)
  expect(setGlobalFilter).not.toHaveBeenCalled()
  dispose()
})
