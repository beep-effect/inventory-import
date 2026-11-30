/**
 * The registry of kinds, read alone. It began as the scratchpad's `kind-registry` experiment (explorations/
 * module-taxonomy, experiment 3; graduated on 2026-11-29 by decision 36): its table is `Kinds.schema.ts` since
 * goals/module-kinds step 1, and what the experiment asked of it is asked here. `laws block-files` and
 * `laws boundaries` read the registry over whole trees in their own tests.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import {
  Placement,
  endingOf,
  isVendored,
  kinds,
  layerOf,
  patternKey,
  place,
  renamed
} from "../src/commands/Laws/Kinds.schema.ts"

const importedBy = (ending: string) => O.map(R.get(kinds, ending), (kind) => kind.importedBy)

describe("the registry of kinds", () => {
  it("reads a file's ending as the word before its extension", () => {
    expect(endingOf("packages/catalog/domain/src/Item/Item.view.ts")).toEqual(O.some("view"))
    expect(endingOf("src/Thing.view.mts")).toEqual(O.some("view"))
    expect(endingOf("src/Items.screen.tsx")).toEqual(O.some("screen"))
    expect(endingOf("src/Host.test-layer.ts")).toEqual(O.some("test-layer"))
    expect(endingOf("packages/catalog/host/src/Host.ts")).toEqual(O.none())
  })

  it("holds a file whose kind its layer holds, and names what is wrong with the rest", () => {
    expect(place({ file: "src/Item/Item.view.ts", layer: "domain" })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Host.ts", layer: "host" })).toEqual(Placement.cases.NoEnding.make({}))
    expect(place({ file: "src/Totals.thing.ts", layer: "domain" })).toEqual(
      Placement.cases.Unknown.make({ ending: "thing" })
    )
    expect(place({ file: "src/Items.screen.tsx", layer: "domain" })).toEqual(
      Placement.cases.WrongLayer.make({ ending: "screen", heldBy: ["web", "app"] })
    )
  })

  it("leaves a package's internal files alone, and holds a library's file named for its module", () => {
    expect(place({ file: "src/internal/Helpers.ts", layer: "domain" })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/internal/Odd.thing.ts", layer: "web" })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Text.ts", layer: "library" })).toEqual(Placement.cases.Held.make({}))
  })

  // What the experiment found first: nine files of the two contexts declared a port under another kind's name.
  it("renames an ending that says what another kind says", () => {
    expect(place({ file: "src/Item/ItemStore.store.ts", layer: "domain" })).toEqual(
      Placement.cases.Renamed.make({ ending: "store", to: "port" })
    )
    expect(place({ file: "src/Model/Allowance.gateway.ts", layer: "domain" })).toEqual(
      Placement.cases.Renamed.make({ ending: "gateway", to: "port" })
    )
    expect(A.every(R.values(renamed), (to) => R.has(kinds, to))).toBe(true)
    expect(A.some(R.keys(renamed), (from) => R.has(kinds, from))).toBe(false)
  })

  // The rule the experiment wrote its table of importers from: a screen never loads a port, a handler or an in-memory
  // twin, and a rule the screen and the server both run is open to it.
  it("closes the edges of a model to a screen", () => {
    const edges = ["port", "ports", "handler", "handlers", "memory"]
    expect(A.every(edges, (edge) => O.exists(importedBy(edge), (who) => !A.contains(who, "web")))).toBe(true)
    expect(A.every(edges, (edge) => O.exists(importedBy(edge), (who) => A.contains(who, "domain")))).toBe(true)
    expect(O.exists(importedBy("rules"), (who) => A.contains(who, "web"))).toBe(true)
    expect(O.exists(importedBy("screen"), (who) => A.contains(who, "host"))).toBe(false)
  })

  // Decision 37: one file is one form, held by a context's web package and imported by a screen.
  it("holds a form in a context's web package, for a screen to import", () => {
    expect(place({ file: "src/Item/ItemEdit.form.ts", layer: "web" })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Item/ItemEdit.form.ts", layer: "domain" })).toEqual(
      Placement.cases.WrongLayer.make({ ending: "form", heldBy: ["web"] })
    )
    expect(importedBy("form")).toEqual(O.some(["web", "app"]))
  })

  it("gives every kind a layer that holds it and someone who may import it", () => {
    expect(A.filter(R.toEntries(kinds), ([, kind]) => A.isReadonlyArrayEmpty(kind.heldBy))).toEqual([])
    expect(A.filter(R.toEntries(kinds), ([, kind]) => A.isReadonlyArrayEmpty(kind.importedBy))).toEqual([])
  })

  it("writes one pattern key for each kind a package opens", () => {
    expect(patternKey("event")).toEqual(["./*.event", "./src/*.event.ts"])
  })

  it("reads a workspace's layer from its folder, then its own word, then its family's", () => {
    expect(layerOf({ dir: "apps/inventory", family: O.none(), layer: O.none() })).toEqual(O.some("app"))
    expect(layerOf({ dir: "packages/catalog/domain", family: O.some("catalog"), layer: O.some("domain") })).toEqual(
      O.some("domain")
    )
    expect(layerOf({ dir: "packages/drivers/d1", family: O.some("drivers"), layer: O.none() })).toEqual(
      O.some("driver")
    )
    expect(layerOf({ dir: "packages/tooling/tool/cli", family: O.some("tooling"), layer: O.none() })).toEqual(
      O.some("tool")
    )
    expect(layerOf({ dir: "scratchpad", family: O.none(), layer: O.none() })).toEqual(O.none())
    expect(layerOf({ dir: "packages/odd", family: O.some("odd"), layer: O.some("nothing") })).toEqual(O.none())
  })

  it("does not ask a file vendored from beep-effect", () => {
    expect(isVendored("// Vendored from beep-effect packages/common/schema\nexport {}\n")).toBe(true)
    expect(isVendored("export {}\n// Vendored from beep-effect packages/common/schema\n")).toBe(false)
  })
})
