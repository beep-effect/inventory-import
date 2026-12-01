/**
 * `perKey`, the one way to key an atom. The rule that would hurt if wrong: the same key gives back the same atom for as
 * long as the page is open, so what a keyed atom holds (a kept decision, a hold of five minutes) is never made anew and
 * lost; a new key makes its atom once.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey.runtime"

describe("perKey", () => {
  it("gives the same atom for the same key, and makes each key's atom once", () => {
    let made = 0
    const countOf = perKey((key: string) => {
      made += 1
      return Atom.make(key.length).pipe(Atom.keepAlive)
    })
    const first = countOf("SHH-9574")
    expect(countOf("SHH-9574")).toBe(first)
    expect(made).toBe(1)
    const other = countOf("SHH9574")
    expect(other).not.toBe(first)
    expect(made).toBe(2)
  })

  it("keeps what a keyed atom holds, read again through its key", () => {
    const keptOf = perKey((_key: string) => Atom.make(0).pipe(Atom.keepAlive))
    const registry = AtomRegistry.make()
    registry.set(keptOf("import-1"), 8)
    expect(registry.get(keptOf("import-1"))).toBe(8)
    expect(registry.get(keptOf("import-2"))).toBe(0)
  })
})
