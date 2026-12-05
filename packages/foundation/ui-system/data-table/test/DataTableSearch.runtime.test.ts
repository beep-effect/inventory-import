/**
 * The table's own search box: it takes only the search's text and its change, keeps the typed spelling until it asks,
 * asks for the trimmed text, and shows a text changed from elsewhere in place of its draft.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { TableQuery } from "@beep/table-schema/TableQuery"

import { searchTextOf } from "@inventory/data-table/DataTableSearch.atoms"
import { searchBox } from "@inventory/data-table/DataTableSearch.runtime"

const boxOver = (text: string) => {
  const registry = AtomRegistry.make()
  const held = Atom.make(text)
  const box = searchBox({ fieldId: "search", text: held }, registry)
  registry.mount(box.shown)
  return { registry, held, box }
}

describe("the search box's text", () => {
  it("reads the query's search and writes a change into it, cut at 200 characters", () => {
    const registry = AtomRegistry.make()
    const query = Atom.make(TableQuery.empty)
    const text = searchTextOf(query)
    registry.mount(text)
    registry.set(text, "steel")
    expect(registry.get(query).search).toBe("steel")
    registry.set(
      text,
      A.join(
        A.makeBy(250, () => "x"),
        ""
      )
    )
    expect(registry.get(text)).toHaveLength(200)
    expect(registry.get(query).search).toHaveLength(200)
    registry.dispose()
  })
})

describe("the table's search box", () => {
  it("keeps the typed spelling, and Enter asks for it trimmed", () => {
    const { registry, held, box } = boxOver("")
    box.type("  brass  ")
    expect(registry.get(box.shown).draft).toBe("  brass  ")
    expect(registry.get(box.shown).waiting).toBe(true)
    box.askNow()
    expect(registry.get(held)).toBe("brass")
    expect(registry.get(box.shown).asked).toBe("brass")
    expect(registry.get(box.shown).waiting).toBe(false)
    registry.dispose()
  })

  it("shows a text changed from elsewhere and drops the draft that waited", () => {
    const { registry, held, box } = boxOver("")
    box.type("brass")
    expect(registry.get(box.shown).waiting).toBe(true)
    registry.set(held, "steel")
    expect(registry.get(box.shown).draft).toBe("steel")
    expect(registry.get(box.shown).waiting).toBe(false)
    registry.dispose()
  })
})
