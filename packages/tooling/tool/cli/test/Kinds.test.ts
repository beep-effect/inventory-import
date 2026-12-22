/**
 * The registry of kinds, read alone. It began as the scratchpad's `kind-registry` experiment: its table is
 * `Kinds.schema.ts` since it graduated, and what the experiment asked of it is asked here. `laws block-files` and
 * `laws boundaries` read the registry over whole trees in their own tests.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import type { Layer } from "../src/commands/Laws/Kinds.schema.ts"
import {
  Placement,
  endingOf,
  isUiIdentity,
  isVendored,
  kinds,
  layerOf,
  patternKey,
  place,
  registeredKind,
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
    expect(place({ file: "src/Item/Item.view.ts", layer: "domain", ui: false })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Host.ts", layer: "host", ui: false })).toEqual(Placement.cases.NoEnding.make({}))
    expect(place({ file: "src/Totals.thing.ts", layer: "domain", ui: false })).toEqual(
      Placement.cases.Unknown.make({ ending: "thing" })
    )
    expect(place({ file: "src/Items.screen.tsx", layer: "domain", ui: false })).toEqual(
      Placement.cases.WrongLayer.make({ ending: "screen", heldBy: ["web", "app"] })
    )
  })

  it("reads the fixture kind only under a package's src/, so a test's or a scratchpad's fixtures keep no kind", () => {
    const inSource = "packages/tooling/tool/app-map/src/Playwright.fixture.ts"
    const elsewhere = [
      "packages/client/test/Counting.fixture.ts",
      "packages/client/test/support/Fetch.fixture.ts",
      "packages/tooling/tool/app-map/test/fixtures/Browser.fixture.ts",
      "scratchpad/experiments/data-table/test/table/Table.fixture.ts"
    ]
    assertSome(
      O.map(registeredKind(inSource), (kind) => kind.sourceOnly),
      true
    )
    expect(place({ file: inSource, layer: "tool", ui: false })).toEqual(Placement.cases.Held.make({}))
    for (const file of elsewhere) assertNone(registeredKind(file))
    expect(A.map(elsewhere, (file) => place({ file, layer: "tool", ui: false }))).toEqual(
      A.map(elsewhere, () => Placement.cases.Unknown.make({ ending: "fixture" }))
    )
    assertSome(
      O.map(registeredKind("packages/x/test/Item.view.ts"), (kind) => kind.sourceOnly),
      false
    )
  })

  it("leaves a package's internal files alone, and holds a library's file named for its module", () => {
    expect(place({ file: "src/internal/Helpers.ts", layer: "domain", ui: false })).toEqual(
      Placement.cases.Held.make({})
    )
    expect(place({ file: "src/internal/Odd.thing.ts", layer: "web", ui: false })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Text.ts", layer: "library", ui: false })).toEqual(Placement.cases.Held.make({}))
  })

  // In a UI package internal/ is no exemption, and the source's internal folder holds identity.ts and nothing else.
  // decision: 2026-11-29-internal-is-no-exemption-in-a-ui-package
  // decision: 2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package
  it("refuses a UI package's internal files but src/internal/identity.ts, and leaves the others' alone", () => {
    expect(place({ file: "packages/review/src/internal/parts.tsx", layer: "review", ui: true })).toEqual(
      Placement.cases.Internal.make({})
    )
    expect(place({ file: "packages/catalog/web/src/internal/Odd.thing.ts", layer: "web", ui: true })).toEqual(
      Placement.cases.Internal.make({})
    )
    expect(place({ file: "packages/review/src/internal/identity.ts", layer: "review", ui: true })).toEqual(
      Placement.cases.Held.make({})
    )
    expect(place({ file: "packages/review/src/Grid/internal/identity.ts", layer: "review", ui: true })).toEqual(
      Placement.cases.Internal.make({})
    )
    expect(place({ file: "packages/review/src/internal/identity.tsx", layer: "review", ui: true })).toEqual(
      Placement.cases.Internal.make({})
    )
    expect(place({ file: "packages/catalog/web/src/internal/Odd.thing.ts", layer: "web", ui: false })).toEqual(
      Placement.cases.Held.make({})
    )
    expect(isUiIdentity("packages/foundation/ui-system/form/src/internal/identity.ts")).toBe(true)
    expect(isUiIdentity("apps/inventory/src/web/internal/identity.ts")).toBe(false)
  })

  // What the experiment found first: nine files of the two contexts declared a port under another kind's name.
  it("renames an ending that says what another kind says", () => {
    expect(place({ file: "src/Item/ItemStore.store.ts", layer: "domain", ui: false })).toEqual(
      Placement.cases.Renamed.make({ ending: "store", to: "port" })
    )
    expect(place({ file: "src/Model/Allowance.gateway.ts", layer: "domain", ui: false })).toEqual(
      Placement.cases.Renamed.make({ ending: "gateway", to: "port" })
    )
    expect(R.every(renamed, (to) => R.has(kinds, to))).toBe(true)
    expect(R.some(renamed, (_, from) => R.has(kinds, from))).toBe(false)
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
    expect(place({ file: "src/Item/ItemEdit.form.ts", layer: "web", ui: false })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Item/ItemEdit.form.ts", layer: "domain", ui: false })).toEqual(
      Placement.cases.WrongLayer.make({ ending: "form", heldBy: ["web"] })
    )
    expect(importedBy("form")).toEqual(O.some(["web", "app"]))
  })

  // A table is its own kind, and tables live in each context's host.
  // decision: 2026-12-03-a-table-is-its-own-kind
  // decision: 2026-12-03-tables-live-in-each-contexts-host
  // Its relations are a kind beside it. Only a host holds either, and a host or the app loads one.
  it("reserves public tables and relations for hosts, including when a local store exists", () => {
    expect(endingOf("packages/catalog/host/src/ItemRow.table.ts")).toEqual(O.some("table"))
    expect(place({ file: "src/ItemRow.table.ts", layer: "host", ui: false })).toEqual(Placement.cases.Held.make({}))
    expect(place({ file: "src/Auth.relations.ts", layer: "host", ui: false })).toEqual(Placement.cases.Held.make({}))
    const others: ReadonlyArray<Layer> = [
      "contract",
      "domain",
      "local",
      "web",
      "kernel",
      "driver",
      "client",
      "app",
      "library"
    ]
    A.forEach(others, (layer) => {
      expect(place({ file: "src/ItemRow.table.ts", layer, ui: false })).toEqual(
        Placement.cases.WrongLayer.make({ ending: "table", heldBy: ["host"] })
      )
      expect(place({ file: "src/Auth.relations.ts", layer, ui: false })).toEqual(
        Placement.cases.WrongLayer.make({ ending: "relations", heldBy: ["host"] })
      )
    })
    expect(importedBy("table")).toEqual(O.some(["host", "app"]))
    expect(importedBy("relations")).toEqual(O.some(["host", "app"]))
  })

  // The UI layers' batch of kinds, and the app's two after it: no new kind, more holders.
  // decision: 2026-11-29-the-ui-layers-batch-of-kinds
  // Each holder it adds, and a layer it leaves out of each row, which still refuses the file.
  const batch: ReadonlyArray<readonly [file: string, joins: ReadonlyArray<Layer>, refuses: Layer]> = [
    ["src/Items/ItemsTable.component.tsx", ["web"], "domain"],
    ["src/Items/values/Filter.value.ts", ["web", "review", "app", "library"], "client"],
    ["src/Clipboard.browser.ts", ["web", "review", "library"], "domain"],
    ["src/Items/Items.hook.ts", ["web", "app", "library"], "client"],
    ["src/Review.runtime.ts", ["review", "library"], "kernel"],
    ["src/Units.data.ts", ["library"], "driver"],
    ["src/Reader.main.ts", ["web"], "review"],
    // The review region's shapes are all values since its files split: it holds no schema file.
    ["src/Review.schema.ts", ["client", "library"], "review"]
  ]

  it("holds each kind of the UI layers' batch in the layers it joins, and still refuses it elsewhere", () => {
    for (const [file, joins, refuses] of batch) {
      for (const layer of joins) expect(place({ file, layer, ui: false })).toEqual(Placement.cases.Held.make({}))
      expect(Placement.guards.WrongLayer(place({ file, layer: refuses, ui: false }))).toBe(true)
    }
    expect(place({ file: "src/Items/ItemsTable.component.tsx", layer: "host", ui: false })).toEqual(
      Placement.cases.WrongLayer.make({ ending: "component", heldBy: ["web", "review", "app", "library"] })
    )
    expect(place({ file: "src/Filter.value.ts", layer: "client", ui: false })).toEqual(
      Placement.cases.WrongLayer.make({
        ending: "value",
        heldBy: ["contract", "domain", "web", "review", "app", "library"]
      })
    )
    expect(place({ file: "src/Items.hook.ts", layer: "client", ui: false })).toEqual(
      Placement.cases.WrongLayer.make({ ending: "hook", heldBy: ["web", "driver", "review", "app", "library"] })
    )
  })

  // A word that means another thing in a UI layer says so there (`elsewhere`), and keeps its first meaning.
  it("says what a UI layer's file of the batch holds where the ending first meant another thing", () => {
    const said: {
      (layer: Layer): (ending: string) => O.Option<string>
      (ending: string, layer: Layer): O.Option<string>
    } = dual(2, (ending: string, layer: Layer) =>
      O.flatMap(R.get(kinds, ending), (kind) => R.get(kind.elsewhere, layer))
    )
    for (const layer of ["web", "review", "app", "library"] as const) {
      expect(said("value", layer)).toEqual(
        O.some("one exported UI shape, the file named for it, with its helpers and the lists only it uses")
      )
      expect(said("hook", layer)).toEqual(
        O.some("use<X> functions, each a React hook, and the React contexts they read")
      )
    }
    expect(said("value", "domain")).toEqual(O.none())
    expect(said("hook", "driver")).toEqual(O.none())
    expect(said("main", "web")).toEqual(O.some("an entry: the spreadsheet reader's worker"))
    expect(said("state", "web")).toEqual(
      O.some(
        "one machine: State, Message, Intent, initial and update, with the state's own cases, read whole as <Stem>State"
      )
    )
    const aRuntime =
      "the atom runtime, the factories that make a kit of atoms and the functions and Effects that work through the registry"
    expect(said("runtime", "review")).toEqual(O.some(aRuntime))
    expect(said("runtime", "library")).toEqual(O.some(aRuntime))
  })

  // A slice's web package opens the kinds the app reads of it; a library opens the kinds others read of the kit and
  // the form package; the client the five others read of it; the review region the seven others read of it. The app
  // opens nothing.
  // decision: 2026-11-30-a-slices-web-package-opens-the-kinds-the-app-reads
  // decision: 2026-11-30-each-ui-package-opens-the-kinds-others-read-of-it
  it("opens from a web package the nine kinds the app reads, from a library the kit's and the form's, from the client five, from the review region seven, and nothing from the app", () => {
    const openedBy = (layer: Layer): ReadonlyArray<string> =>
      A.sort(
        A.map(
          A.filter(R.toEntries(kinds), ([, kind]) => A.contains(kind.exportedBy, layer)),
          ([ending]) => ending
        ),
        Order.String
      )
    expect(openedBy("web")).toEqual([
      "atoms",
      "browser",
      "component",
      "data",
      "rules",
      "runtime",
      "screen",
      "state",
      "value"
    ])
    expect(openedBy("library")).toEqual(["atoms", "browser", "component", "data", "hook", "rules", "runtime", "value"])
    expect(openedBy("client")).toEqual(["atoms", "browser", "rules", "runtime", "schema"])
    expect(openedBy("review")).toEqual(["atoms", "browser", "component", "data", "hook", "rules", "value"])
    expect(openedBy("local")).toEqual(["browser", "schema"])
    expect(openedBy("app")).toEqual([])
    expect(O.map(R.get(kinds, "value"), (kind) => kind.exportedBy)).toEqual(
      O.some(["contract", "domain", "web", "library", "review"])
    )
    expect(O.map(R.get(kinds, "rules"), (kind) => kind.exportedBy)).toEqual(
      O.some(["contract", "domain", "web", "library", "client", "review"])
    )
    expect(O.map(R.get(kinds, "schema"), (kind) => kind.exportedBy)).toEqual(O.some(["local", "client"]))
    expect(O.map(R.get(kinds, "state"), (kind) => kind.exportedBy)).toEqual(O.some(["domain", "web"]))
  })

  // Rule holds: what each UI row's file holds, as a word the law reads (`uiHolds`).
  const uiRows = {
    value: "Shape",
    state: "Machine",
    rules: "Functions",
    screen: "Components",
    atoms: "Atoms",
    runtime: "Runtime",
    form: "Form",
    main: "Entry",
    data: "Constants",
    component: "Components",
    hook: "Hooks",
    browser: "Browser"
  } as const

  it("says what each UI row's file holds, on every UI row and on no other", () => {
    const said = R.filterMap(
      kinds,
      Filter.fromPredicateOption((kind) => kind.uiHolds)
    )
    expect(said).toEqual(uiRows)
    const uiLayers: ReadonlyArray<Layer> = ["web", "review", "app", "library"]
    for (const ending of R.keys(uiRows)) {
      expect(
        O.exists(R.get(kinds, ending), (kind) => A.some(uiLayers, (layer) => A.contains(kind.heldBy, layer)))
      ).toBe(true)
    }
  })

  // A ui-system library's file takes a kind's ending as every UI layer's does (the UI layers' batch, which changes the
  // second half of decision 29); another library's file named for its module is still held.
  it("lifts a ui-system library's file with no ending, and still holds another library's", () => {
    expect(place({ file: "packages/foundation/ui-system/ui/src/Theme.tsx", layer: "library", ui: true })).toEqual(
      Placement.cases.NoEnding.make({})
    )
    expect(place({ file: "packages/foundation/modeling/text/src/Text.ts", layer: "library", ui: false })).toEqual(
      Placement.cases.Held.make({})
    )
    expect(
      place({ file: "packages/foundation/ui-system/ui/src/Theme.component.tsx", layer: "library", ui: true })
    ).toEqual(Placement.cases.Held.make({}))
  })

  it("gives every kind a layer that holds it and someone who may import it", () => {
    expect(R.toEntries(R.filter(kinds, (kind) => A.isReadonlyArrayEmpty(kind.heldBy)))).toEqual([])
    expect(R.toEntries(R.filter(kinds, (kind) => A.isReadonlyArrayEmpty(kind.importedBy)))).toEqual([])
  })

  it("writes one pattern key for each kind a package opens", () => {
    expect(patternKey("event")).toEqual(["./*.event", "./src/*.event.ts"])
  })

  // The pilot's key in catalog-web's package.json is exactly what the maker writes.
  it("writes a .tsx target for a kind whose file draws JSX, a screen and a component, and .ts for every other", () => {
    expect(patternKey("component")).toEqual(["./*.component", "./src/*.component.tsx"])
    expect(patternKey("screen")).toEqual(["./*.screen", "./src/*.screen.tsx"])
    expect(patternKey("atoms")).toEqual(["./*.atoms", "./src/*.atoms.ts"])
    expect(
      A.map(
        A.filter(R.toEntries(kinds), ([, kind]) => kind.extension === "tsx"),
        ([ending]) => ending
      )
    ).toEqual(["screen", "component"])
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
