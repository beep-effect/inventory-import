import { describe, expect, it } from "@effect/vitest"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { counted, said } from "./DataTable.atoms.ts"

describe("data-table", () => {
  it("says what was counted", () => {
    const registry = AtomRegistry.make()
    expect(registry.get(said)).toBe("0 items counted")
    registry.set(counted, 1)
    expect(registry.get(said)).toBe("1 item counted")
  })
})
