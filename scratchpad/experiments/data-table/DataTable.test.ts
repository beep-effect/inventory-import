import { describe, expect, it } from "@effect/vitest"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { selectedSample } from "./DataTable.atoms.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"

describe("data-table", () => {
  it("starts with the messy sample and lets the screen select the clean one", () => {
    const registry = AtomRegistry.make()
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Messy)
    registry.set(selectedSample, ItemSample.Enum.Clean)
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Clean)
    registry.dispose()
  })
})
