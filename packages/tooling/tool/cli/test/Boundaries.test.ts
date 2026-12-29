import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { BoundariesFinding, boundaries, resolveExport } from "../src/commands/Laws/Boundaries.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

type PkgOptions = { readonly dependencies?: Record<string, string> }

const pkg: {
  (beep: Record<string, string>, options: PkgOptions): (name: string) => string
  (name: string, beep: Record<string, string>, options: PkgOptions): string
} = dual(
  3,
  (name: string, beep: Record<string, string>, { dependencies = R.empty<string, string>() }: PkgOptions): string =>
    json({ name, beep, dependencies })
)

const base = {
  "packages/kernel/package.json": pkg("@x/kernel", { family: "kernel" }, {}),
  "packages/ui/package.json": pkg("@x/ui", { family: "ui-system" }, {}),
  "packages/tooling/tool/cli/package.json": pkg("@x/cli", { family: "tooling" }, {})
}

// Put together here, so the rule does not read this file as reaching into apps/ itself.
const intoApps = `import ${'"../../../apps/shop/src/x"'}`

describe("laws boundaries", () => {
  it.effect(
    "passes when each workspace imports what it declares and its row allows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "apps/shop/package.json": pkg(
            "@x/shop",
            {},
            { dependencies: { "@x/ui": "workspace:*", "@x/kernel": "workspace:*" } }
          ),
          "apps/shop/src/main.ts": 'import { a } from "@x/ui/button"\nimport { b } from "@x/kernel"\nexport { a, b }\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual(["out: check-boundaries OK  4 workspaces"])
    })
  )

  it.effect(
    "refuses a family it does not know, and does not refuse an import of that package a second time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/schema/package.json": pkg("@x/schema", { family: "fundation" }, {}),
          "packages/kernel/package.json": pkg(
            "@x/kernel",
            { family: "kernel" },
            { dependencies: { "@x/schema": "workspace:*" } }
          ),
          "packages/kernel/src/a.ts": 'import "@x/schema"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        'err:   @x/schema names the family "fundation", which the boundaries law does not know (beep.family in its package.json): name one of context, drivers, foundation, tooling, ui-system, kernel, infra, ontology, web-kit, app'
      ])
    })
  )

  it.effect(
    "tells an app by its folder: an app with no family passes, a package outside apps/ with none is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          // No beep block at all, as the model app's package.json; and one with no family, as the inventory app's.
          "apps/model/package.json": json({ name: "@x/model", dependencies: { "@x/kernel": "workspace:*" } }),
          "apps/shop/package.json": json({ name: "@x/shop", beep: { modules: ["Items"] } }),
          "packages/loose/package.json": json({ name: "@x/loose" })
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/loose names no family (beep.family in its package.json): name one of context, drivers, foundation, tooling, ui-system, kernel, infra, ontology, web-kit, app"
      ])
    })
  )

  it.effect(
    "refuses a layer its family does not take, a context's package with none, and a package with no family",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/shop-db/package.json": pkg(
            "@x/shop-db",
            { family: "context", context: "shop", layer: "database" },
            {}
          ),
          "packages/shop-x/package.json": pkg("@x/shop-x", { family: "context", context: "shop" }, {}),
          "packages/review/package.json": pkg("@x/review", { family: "ui-system", layer: "screens" }, {}),
          "packages/schema/package.json": pkg("@x/schema", { family: "foundation", layer: "domain" }, {}),
          "packages/loose/package.json": pkg("@x/loose", {}, {})
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/loose names no family (beep.family in its package.json): name one of context, drivers, foundation, tooling, ui-system, kernel, infra, ontology, web-kit, app",
        'err:   @x/review names the layer "screens" (beep.layer in its package.json), and a ui-system package names one of review, library',
        'err:   @x/schema names the layer "domain" (beep.layer in its package.json), and a foundation package names none: take it out',
        'err:   @x/shop-db names the layer "database" (beep.layer in its package.json), and a context package names one of contract, domain, host, local, web',
        "err:   @x/shop-x names no layer (beep.layer in its package.json), and a context package names one of contract, domain, host, local, web"
      ])
    })
  )

  it.effect(
    "names an undeclared import, a refused one, and a path into apps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/kernel/package.json": pkg(
            "@x/kernel",
            { family: "kernel" },
            { dependencies: { "@x/ui": "workspace:*" } }
          ),
          "packages/kernel/src/a.ts": `import "@x/ui/button"\n${intoApps}\n`,
          "packages/ui/src/b.ts": 'export const k = import("@x/kernel")\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/kernel declares @x/ui, which its layer may not use",
        "err:   packages/kernel/src/a.ts imports @x/ui, which its layer may not use",
        'err:   packages/kernel/src/a.ts imports "../../../apps/shop/src/x": a package never reaches into apps/',
        "err:   packages/ui/src/b.ts imports @x/kernel, which @x/ui does not declare"
      ])
    })
  )

  it.effect(
    "names a relative path into another package, and lets one reach a file no package owns (IM-6)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "apps/shop/package.json": pkg("@x/shop", {}, { dependencies: { "@x/ui": "workspace:*" } }),
          // Into the design system's test fixtures by a path: refused, as the gallery's once were.
          "apps/shop/src/main.ts":
            'import { rows } from "../../../packages/ui/test/fixtures/rows.ts"\nexport { rows }\n',
          // A document read as text, the root's own configuration and a file of its own package: each passes.
          "packages/ui/src/c.ts":
            'import words from "../../../docs/words.md?raw"\nimport { shared } from "../../../vitest.shared.ts"\n' +
            'import { b } from "./b.ts"\nexport { words, shared, b }\n',
          "packages/ui/src/b.ts": "export const b = 1\n"
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        'err:   apps/shop/src/main.ts imports "../../../packages/ui/test/fixtures/rows.ts": a relative path never reaches into another package. Import it by that package\'s name, from what that package exports (imports.md, IM-6)'
      ])
    })
  )

  it.effect(
    "names a third-party package a workspace imports without declaring it, under any hoisted name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({
            name: "root",
            workspaces: ["packages/*", "apps/*"],
            dependencies: { tslib: "2.8.1" }
          }),
          "packages/ui/package.json": pkg("@x/ui", { family: "ui-system" }, { dependencies: { react: "19.0.0" } }),
          // Declared, what the root runs every workspace with, a built-in, a path, and words that only look like an
          // import: all pass.
          "packages/ui/src/fine.ts":
            'import { useRef } from "react"\nimport "tslib"\nimport "node:path"\nimport "./local"\n' +
            '// import x from "use-callback-ref"\nexport const text = `import y from "@tanstack/react-store"`\n',
          // The same hooks under the names another package's dependencies were hoisted as.
          "packages/ui/src/hoisted.tsx":
            'import { useCallbackRef } from "use-callback-ref"\nexport * from "@tanstack/react-store"\n' +
            'export const late = () => import("@hoisted/utils/useForcedRerendering")\n',
          "apps/shop/package.json": pkg("@x/shop", {}, {}),
          "apps/shop/src/main.ts": 'import { a } from "@/lib/a"\nimport "@hoisted/utilities"\nexport { a }\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   apps/shop/src/main.ts imports @hoisted/utilities, which @x/shop does not declare (add it where it is used)",
        "err:   packages/ui/src/hoisted.tsx imports use-callback-ref, which @x/ui does not declare (add it where it is used)",
        "err:   packages/ui/src/hoisted.tsx imports @tanstack/react-store, which @x/ui does not declare (add it where it is used)",
        "err:   packages/ui/src/hoisted.tsx imports @hoisted/utils, which @x/ui does not declare (add it where it is used)"
      ])
    })
  )

  it.effect(
    "refuses in src what a workspace declares only for its tests, and lets its tests import it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({
            name: "root",
            workspaces: ["packages/*", "apps/*"],
            devDependencies: { vitest: "5.1.0" }
          }),
          "packages/review/package.json": json({
            name: "@x/review",
            beep: { family: "web-kit" },
            dependencies: { effect: "4.1.4", "@x/kernel": "workspace:*" },
            peerDependencies: { react: "19.0.0" },
            devDependencies: { "@tanstack/store": "0.11.2", "@x/ui": "workspace:*" }
          }),
          // The code: a dependency, a peer, and two packages declared only for the tests.
          "packages/review/src/Region.ts":
            'import * as O from "effect/Option"\nimport { useRef } from "react"\n' +
            'import { createAtom } from "@tanstack/store"\nimport "@x/kernel"\nexport { O, useRef, createAtom }\n',
          "packages/review/src/Grid.ts": 'export const late = () => import("@x/ui/button")\n',
          // The test may import what is declared for it.
          "packages/review/test/Region.test.ts": 'import { createAtom } from "@tanstack/store"\nexport { createAtom }\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/review declares @x/ui, which its layer may not use",
        "err:   packages/review/src/Grid.ts imports @x/ui, which @x/review declares only for its tests (devDependencies): declare it in dependencies, or keep it in test",
        "err:   packages/review/src/Region.ts imports @tanstack/store, which @x/review declares only for its tests (devDependencies): declare it in dependencies, or keep it in test"
      ])
    })
  )

  // The holes the second review found: the root's tools (its devDependencies) passed in any src, and TypeScript's
  // own `import x = require()` was never read.
  it.effect(
    "refuses in src a tool only the root's devDependencies declare, and reads import x = require()",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({
            name: "root",
            workspaces: ["packages/*", "apps/*"],
            dependencies: { tslib: "2.8.1" },
            devDependencies: { typescript: "7.0.2", vitest: "5.1.0" }
          }),
          "packages/ui/package.json": pkg("@x/ui", { family: "ui-system" }, { dependencies: { react: "19.0.0" } }),
          // The code: what the root runs everything with passes; its tools, and a package required the old way, not.
          "packages/ui/src/tool.ts":
            'import "tslib"\nimport ts from "typescript"\nimport store = require("@tanstack/store")\n' +
            'import kernel = require("@x/kernel")\nexport { ts, store, kernel }\n',
          // The tests are run by the root's tools: they may import them, in either form.
          "packages/ui/test/tool.test.ts":
            'import { it } from "vitest"\nimport ts = require("typescript")\nexport { it, ts }\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   packages/ui/src/tool.ts imports typescript, which @x/ui does not declare (add it where it is used)",
        "err:   packages/ui/src/tool.ts imports @tanstack/store, which @x/ui does not declare (add it where it is used)",
        "err:   packages/ui/src/tool.ts imports @x/kernel, which @x/ui does not declare"
      ])
    })
  )

  it.effect(
    "lets nothing depend on the tooling package, not even an app",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { ...base, "apps/shop/package.json": pkg("@x/shop", {}, { dependencies: { "@x/cli": "workspace:*" } }) },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/shop declares @x/cli, which its layer may not use"
      ])
    })
  )

  it.effect(
    "lets nothing depend on the infra package, not even an app, and lets it use only the foundation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/schema/package.json": pkg("@x/schema", { family: "foundation" }, {}),
          "packages/infra/package.json": pkg(
            "@x/infra",
            { family: "infra" },
            { dependencies: { "@x/schema": "workspace:*", "@x/kernel": "workspace:*" } }
          ),
          "packages/infra/src/stack.ts": 'import "@x/schema"\n',
          "apps/shop/package.json": pkg("@x/shop", {}, { dependencies: { "@x/infra": "workspace:*" } }),
          "apps/shop/src/main.ts": 'import "@x/infra/Stage"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/shop declares @x/infra, which its layer may not use",
        "err:   apps/shop/src/main.ts imports @x/infra, which its layer may not use",
        "err:   @x/infra declares @x/kernel, which its layer may not use"
      ])
    })
  )

  it.effect(
    "lets an app's tests import the infra package's local stack, declared for its tests, and nothing else of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/infra/package.json": pkg("@x/infra", { family: "infra" }, {}),
          "apps/shop/package.json": json({
            name: "@x/shop",
            beep: {},
            dependencies: {},
            devDependencies: { "@x/infra": "workspace:*" }
          }),
          "apps/shop/test/stack.slow.test.ts": 'import "@x/infra/InventoryDev"\n',
          "apps/shop/test/other.test.ts": 'import "@x/infra/Inventory"\nimport "@x/infra"\n',
          "apps/shop/src/main.ts": 'import "@x/infra/InventoryDev"\n',
          "apps/till/package.json": pkg("@x/till", {}, { dependencies: { "@x/infra": "workspace:*" } }),
          "apps/till/test/stack.slow.test.ts": 'import "@x/infra/InventoryDev"\n',
          "packages/kernel/package.json": json({
            name: "@x/kernel",
            beep: { family: "kernel" },
            devDependencies: { "@x/infra": "workspace:*" }
          }),
          "packages/kernel/test/stack.test.ts": 'import "@x/infra/InventoryDev"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   apps/shop/src/main.ts imports @x/infra, which @x/shop declares only for its tests (devDependencies): declare it in dependencies, or keep it in test",
        "err:   apps/shop/test/other.test.ts imports @x/infra, which its layer may not use",
        "err:   @x/till declares @x/infra, which its layer may not use",
        "err:   apps/till/test/stack.slow.test.ts imports @x/infra, which its layer may not use",
        "err:   @x/kernel declares @x/infra, which its layer may not use",
        "err:   packages/kernel/test/stack.test.ts imports @x/infra, which its layer may not use"
      ])
    })
  )

  // A second app, the model app, with one new row in the boundaries law so the infrastructure package may declare it.
  // The stack yields the model's Worker, so its code imports the app's Worker entry, and nothing else.
  it.effect(
    "lets the infra package's code import the model app's Worker entry, declared, and nothing else of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/infra/package.json": pkg(
            "@x/infra",
            { family: "infra" },
            { dependencies: { "@inventory/model-app": "workspace:*" } }
          ),
          "packages/infra/src/stack.ts": 'import "@inventory/model-app/Worker"\n',
          "packages/infra/src/other.ts": 'import "@inventory/model-app/Routes"\nimport "@inventory/model-app"\n',
          "packages/infra/test/stack.test.ts": 'import "@inventory/model-app/Worker"\n',
          "apps/model/package.json": pkg("@inventory/model-app", {}, {}),
          "packages/drivers/d1/package.json": pkg(
            "@x/d1",
            { family: "drivers" },
            { dependencies: { "@inventory/model-app": "workspace:*" } }
          ),
          "packages/drivers/d1/src/main.ts": 'import "@inventory/model-app/Worker"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/d1 declares @inventory/model-app, which its layer may not use",
        "err:   packages/drivers/d1/src/main.ts imports @inventory/model-app, which its layer may not use",
        "err:   packages/infra/src/other.ts imports @inventory/model-app, which its layer may not use",
        "err:   packages/infra/test/stack.test.ts imports @inventory/model-app, which its layer may not use"
      ])
    })
  )

  // The row names the one app: any other app, the site's included, is still not infra's to declare or import, so the
  // stack never depends on the app whose stack test depends on it.
  it.effect(
    "refuses the infra package any app but the model's Worker, the site's included",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/infra/package.json": pkg(
            "@x/infra",
            { family: "infra" },
            { dependencies: { "@x/site": "workspace:*", "@inventory/model-app": "workspace:*" } }
          ),
          "packages/infra/src/stack.ts": 'import "@x/site/Worker"\nimport "@inventory/model-app/Worker"\n',
          "apps/model/package.json": pkg("@inventory/model-app", {}, {}),
          "apps/site/package.json": json({
            name: "@x/site",
            beep: {},
            dependencies: {},
            devDependencies: { "@x/infra": "workspace:*" }
          }),
          "apps/site/test/stack.slow.test.ts": 'import "@x/infra/InventoryDev"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/infra declares @x/site, which its layer may not use",
        "err:   packages/infra/src/stack.ts imports @x/site, which its layer may not use"
      ])
    })
  )

  // Before, the Worker's exception came ahead of the test-only check, so the stack's code imported the model app
  // declared only in devDependencies and passed. Declared in peerDependencies, it is there for the code.
  it.effect(
    "refuses the Worker entry in src when the infra package declares the model app only for its tests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "packages/infra/package.json": json({
            name: "@x/infra",
            beep: { family: "infra" },
            devDependencies: { "@inventory/model-app": "workspace:*" }
          }),
          "packages/infra/src/stack.ts": 'import "@inventory/model-app/Worker"\n',
          "packages/infra-peer/package.json": json({
            name: "@x/infra-peer",
            beep: { family: "infra" },
            peerDependencies: { "@inventory/model-app": "workspace:*" }
          }),
          "packages/infra-peer/src/stack.ts": 'import "@inventory/model-app/Worker"\n',
          "apps/model/package.json": pkg("@inventory/model-app", {}, {})
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   packages/infra/src/stack.ts imports @inventory/model-app, which @x/infra declares only for its tests (devDependencies): declare it in dependencies, or keep it in test"
      ])
    })
  )

  // The row lets a screen import its context's domain; the registry of kinds says which
  // files of it. Each import is resolved through the package's exports to a file, and the file's ending is its kind.
  it.effect(
    "refuses a screen that loads a port of its model, by the kind of the file the entry names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const context: {
        (options: {
          readonly dependencies?: Record<string, string>
          readonly exports?: Record<string, string>
        }): (layer: string) => string
        (
          layer: string,
          options: {
            readonly dependencies?: Record<string, string>
            readonly exports?: Record<string, string>
          }
        ): string
      } = dual(
        2,
        (
          layer: string,
          {
            dependencies = R.empty<string, string>(),
            exports = R.empty<string, string>()
          }: {
            readonly dependencies?: Record<string, string>
            readonly exports?: Record<string, string>
          }
        ): string =>
          json({ name: `@x/shop-${layer}`, beep: { family: "context", context: "shop", layer }, dependencies, exports })
      )
      const model = { "@x/shop-domain": "workspace:*" }
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({ name: "root", workspaces: ["packages/*", "packages/*/*", "apps/*"] }),
          "packages/shop/domain/package.json": context("domain", {
            dependencies: {},
            exports: {
              "./ItemStore": "./src/ItemStore.port.ts",
              "./ItemRules": "./src/Item.rules.ts",
              "./Restock": "./src/Restock.policy.ts",
              "./StockView": "./src/Stock.view.ts",
              "./Old": "./src/Old.store.ts"
            }
          }),
          "packages/shop/web/package.json": context("web", { dependencies: model }),
          // A port and a policy are closed to a screen, a port under its older ending too; rules and a view are open.
          "packages/shop/web/src/Items.screen.tsx":
            'import { ItemStore } from "@x/shop-domain/ItemStore"\nimport { rules } from "@x/shop-domain/ItemRules"\n' +
            'import { Restock } from "@x/shop-domain/Restock"\nimport { StockView } from "@x/shop-domain/StockView"\n' +
            'export const late = () => import("@x/shop-domain/Old")\nexport { ItemStore, rules, Restock, StockView }\n',
          // Its types load nothing, and a test may stand a port up.
          "packages/shop/web/src/Items.atoms.ts":
            'import type { ItemStore } from "@x/shop-domain/ItemStore"\nexport type Store = ItemStore\n',
          "packages/shop/web/test/Items.test.ts": 'import "@x/shop-domain/ItemStore"\n',
          // The host and the app are who a port is for.
          "packages/shop/host/package.json": context("host", { dependencies: model }),
          "packages/shop/host/src/Shop.host.ts": 'import "@x/shop-domain/ItemStore"\nimport "@x/shop-domain/Restock"\n',
          "apps/till/package.json": pkg("@x/till", {}, { dependencies: model }),
          "apps/till/src/main.ts": 'import "@x/shop-domain/ItemStore"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      const may = "(domain, host, app may; Kinds.schema.ts). Write `import type` if only its types are read"
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        // A key that names one file is still read, and is refused where it is written (decision 25b).
        ...A.map(
          ["./ItemStore", "./ItemRules", "./Restock", "./StockView", "./Old"],
          (key) =>
            `err:   packages/shop/domain/package.json exports ${key}, a key that names one file: a domain exports one pattern key for each kind it opens, as "./*.port": "./src/*.port.ts" (decision 25b)`
        ),
        `err:   packages/shop/web/src/Items.screen.tsx imports @x/shop-domain/ItemStore, a .port.ts file: a web package never loads one ${may}`,
        `err:   packages/shop/web/src/Items.screen.tsx imports @x/shop-domain/Restock, a .policy.ts file: a web package never loads one ${may}`,
        `err:   packages/shop/web/src/Items.screen.tsx imports @x/shop-domain/Old, a .store.ts file: a web package never loads one ${may}`
      ])
    })
  )

  // A web package's first pattern key has a .tsx target. The law reads an import through it
  // to the component's file, as it reads a domain's `.ts` key, and a kind with no key is still found by none.
  it("resolves an import through a web package's pattern key with a .tsx target", () => {
    const exports = {
      "./package.json": "./package.json",
      "./*.component": "./src/*.component.tsx",
      "./ImportPage": "./src/ImportPage.screen.tsx"
    }
    expect(resolveExport({ exports, subpath: "./Notices/KeptNotices.component" })).toEqual(
      O.some("./src/Notices/KeptNotices.component.tsx")
    )
    expect(resolveExport({ exports, subpath: "./ImportPage" })).toEqual(O.some("./src/ImportPage.screen.tsx"))
    expect(resolveExport({ exports, subpath: "./Notices/Notices.atoms" })).toEqual(O.none())
  })

  // Under a pattern key the kind is the specifier's own ending. Read by the key as written, the item store's port
  // specifier finds no entry and would pass.
  it.effect(
    "refuses a screen that loads a port through a pattern key, by the kind the pattern resolves to",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const context: {
        (options: {
          readonly dependencies?: Record<string, string>
          readonly exports?: Record<string, string>
        }): (layer: string) => string
        (
          layer: string,
          options: {
            readonly dependencies?: Record<string, string>
            readonly exports?: Record<string, string>
          }
        ): string
      } = dual(
        2,
        (
          layer: string,
          {
            dependencies = R.empty<string, string>(),
            exports = R.empty<string, string>()
          }: {
            readonly dependencies?: Record<string, string>
            readonly exports?: Record<string, string>
          }
        ): string =>
          json({ name: `@x/shop-${layer}`, beep: { family: "context", context: "shop", layer }, dependencies, exports })
      )
      const model = { "@x/shop-domain": "workspace:*" }
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({ name: "root", workspaces: ["packages/*", "packages/*/*", "apps/*"] }),
          "packages/shop/domain/package.json": context("domain", {
            dependencies: {},
            exports: {
              "./package.json": "./package.json",
              "./*.port": "./src/*.port.ts",
              "./*.rules": "./src/*.rules.ts",
              "./*.view": "./src/*.view.ts",
              // A longer prefix is read first, as node reads it: this one names a policy under `Stock/`.
              "./Stock/*.view": "./src/Stock/*.policy.ts"
            }
          }),
          "packages/shop/web/package.json": context("web", { dependencies: model }),
          "packages/shop/web/src/Items.screen.tsx":
            'import { ItemStore } from "@x/shop-domain/Item/ItemStore.port"\n' +
            'import { rules } from "@x/shop-domain/Item/Item.rules"\n' +
            'import { Lines } from "@x/shop-domain/Lines.view"\n' +
            'import { Restock } from "@x/shop-domain/Stock/Restock.view"\n' +
            "export { ItemStore, rules, Lines, Restock }\n",
          // Its types load nothing, and a test may stand a port up.
          "packages/shop/web/src/Items.atoms.ts":
            'import type { ItemStore } from "@x/shop-domain/Item/ItemStore.port"\nexport type Store = ItemStore\n',
          "packages/shop/web/test/Items.test.ts": 'import "@x/shop-domain/Item/ItemStore.port"\n',
          "packages/shop/host/package.json": context("host", { dependencies: model }),
          "packages/shop/host/src/Shop.host.ts": 'import "@x/shop-domain/Item/ItemStore.port"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      const may = "(domain, host, app may; Kinds.schema.ts). Write `import type` if only its types are read"
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        // A pattern that is not a kind's own is refused where it is written, and still read.
        `err:   packages/shop/domain/package.json exports ./Stock/*.view: a domain's pattern key is "./*.<kind>": "./src/*.<kind>.ts", for a kind whose exportedBy names a domain (Kinds.schema.ts)`,
        `err:   packages/shop/web/src/Items.screen.tsx imports @x/shop-domain/Item/ItemStore.port, a .port.ts file: a web package never loads one ${may}`,
        `err:   packages/shop/web/src/Items.screen.tsx imports @x/shop-domain/Stock/Restock.view, a .policy.ts file: a web package never loads one ${may}`
      ])
    })
  )

  // A regression pin, not a test of the batch: the UI layers' batch of kinds widened heldBy,
  // which this law never reads, and left importedBy and exportedBy as they were. This passes on the
  // registry before the batch too; it fails only if a later change to those two fields stops the app loading these
  // kinds from a web package or lets a domain open one. Kinds.test.ts and BlockFiles.test.ts prove the new holders.
  it.effect(
    "still lets the app load a web package's component, value, browser, hook, runtime and main files, and still keeps a domain from opening a hook",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const context: {
        (options: {
          readonly dependencies?: Record<string, string>
          readonly exports?: Record<string, string>
        }): (layer: string) => string
        (
          layer: string,
          options: {
            readonly dependencies?: Record<string, string>
            readonly exports?: Record<string, string>
          }
        ): string
      } = dual(
        2,
        (
          layer: string,
          {
            dependencies = R.empty<string, string>(),
            exports = R.empty<string, string>()
          }: {
            readonly dependencies?: Record<string, string>
            readonly exports?: Record<string, string>
          }
        ): string =>
          json({ name: `@x/shop-${layer}`, beep: { family: "context", context: "shop", layer }, dependencies, exports })
      )
      const opened = ["component", "value", "browser", "hook", "runtime", "main"]
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({ name: "root", workspaces: ["packages/*", "packages/*/*", "apps/*"] }),
          "packages/shop/domain/package.json": context("domain", {
            dependencies: {},
            exports: { "./package.json": "./package.json", "./*.hook": "./src/*.hook.ts" }
          }),
          "packages/shop/web/package.json": context("web", {
            dependencies: {},
            exports: R.fromIterableWith(opened, (kind) => [`./*.${kind}`, `./src/*.${kind}.ts`] as const)
          }),
          "apps/till/package.json": pkg("@x/till", {}, { dependencies: { "@x/shop-web": "workspace:*" } }),
          "apps/till/src/main.ts":
            'import "@x/shop-web/Items/ItemsTable.component"\nimport "@x/shop-web/Items/values/Filter.value"\n' +
            'import "@x/shop-web/Items/Clipboard.browser"\nimport "@x/shop-web/Items/Items.hook"\n' +
            'import "@x/shop-web/Shop.runtime"\nimport "@x/shop-web/Reader.main"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        `err:   packages/shop/domain/package.json exports ./*.hook: a domain's pattern key is "./*.<kind>": "./src/*.<kind>.ts", for a kind whose exportedBy names a domain (Kinds.schema.ts)`
      ])
    })
  )

  // A domain and a contract export by one pattern key for each
  // kind they open, so a key that names one file is refused there. Any other package keeps its own keys, and a
  // design-system package's are `laws exports`' (exact, no wildcard).
  it.effect(
    "refuses, in a domain and a contract, a key that names one file or a pattern of a kind not opened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const context: {
        (exports: Record<string, unknown>): (layer: string) => string
        (layer: string, exports: Record<string, unknown>): string
      } = dual(2, (layer: string, exports: Record<string, unknown>) =>
        json({ name: `@x/shop-${layer}`, beep: { family: "context", context: "shop", layer }, exports })
      )
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({ name: "root", workspaces: ["packages/*", "packages/*/*", "apps/*"] }),
          "packages/shop/domain/package.json": context("domain", {
            "./package.json": "./package.json",
            "./*.port": "./src/*.port.ts",
            "./*.rules": "./src/*.rules.ts",
            // One file by its key, the old way.
            "./ItemStore": "./src/Item/ItemStore.port.ts",
            // A kind the registry opens to no domain.
            "./*.decision": "./src/*.decision.ts",
            // A kind opened, with a target that is not its own.
            "./*.event": "./src/events/*.ts",
            // A folder under a pattern.
            "./Item/*": "./src/Item/*.ts",
            // Each internal/ folder shut, as Effect does (answer A1): kept.
            "./internal/*": null,
            "./Item/internal/*": null,
            // A null key that shuts no internal/ folder.
            "./Item/secret/*": null
          }),
          "packages/shop/contract/package.json": context("contract", {
            "./package.json": "./package.json",
            "./*.read": "./src/*.read.ts",
            "./Described": "./src/internal/Described.ts",
            // A domain's kind, not a contract's.
            "./*.memory": "./src/*.memory.ts"
          }),
          // A host is not asked, nor a package outside a context.
          "packages/shop/host/package.json": context("host", { "./Shop": "./src/Shop.host.ts" })
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      const one: {
        (key: string, layer: string): (where: string) => string
        (where: string, key: string, layer: string): string
      } = dual(
        3,
        (where: string, key: string, layer: string) =>
          `err:   ${where} exports ${key}, a key that names one file: a ${layer} exports one pattern key for each kind it opens, as "./*.port": "./src/*.port.ts" (decision 25b)`
      )
      const not: {
        (key: string, layer: string): (where: string) => string
        (where: string, key: string, layer: string): string
      } = dual(
        3,
        (where: string, key: string, layer: string) =>
          `err:   ${where} exports ${key}: a ${layer}'s pattern key is "./*.<kind>": "./src/*.<kind>.ts", for a kind whose exportedBy names a ${layer} (Kinds.schema.ts)`
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        one("packages/shop/contract/package.json", "./Described", "contract"),
        not("packages/shop/contract/package.json", "./*.memory", "contract"),
        one("packages/shop/domain/package.json", "./ItemStore", "domain"),
        not("packages/shop/domain/package.json", "./*.decision", "domain"),
        not("packages/shop/domain/package.json", "./*.event", "domain"),
        not("packages/shop/domain/package.json", "./Item/*", "domain"),
        not("packages/shop/domain/package.json", "./Item/secret/*", "domain")
      ])
    })
  )

  // Report 14 section 7.2: the ontology package may use the foundation, the kernel and a context's contract package,
  // and nothing else of the repository's.
  it.effect(
    "lets the ontology package use the foundation, the kernel and a context's contract, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const contextPkg: {
        (layer: string): (name: string) => string
        (name: string, layer: string): string
      } = dual(2, (name: string, layer: string) => pkg(name, { family: "context", context: "access", layer }, {}))
      const ontology = (dependencies: Record<string, string>) =>
        pkg("@x/ontology", { family: "ontology" }, { dependencies })
      const tree = {
        ...base,
        "packages/schema/package.json": pkg("@x/schema", { family: "foundation" }, {}),
        "packages/access/contract/package.json": contextPkg("@x/access-contract", "contract"),
        "packages/access/domain/package.json": contextPkg("@x/access-domain", "domain")
      }
      const passing = yield* inTree(
        {
          ...tree,
          "packages/ontology/package.json": ontology({
            "@x/schema": "workspace:*",
            "@x/kernel": "workspace:*",
            "@x/access-contract": "workspace:*"
          }),
          "packages/ontology/test/a.test.ts":
            'import "@x/schema"\nimport "@x/kernel/Terms"\nimport "@x/access-contract/People"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(passing)).toEqual(["out: check-boundaries OK  7 workspaces"])
      const refused = yield* inTree(
        {
          ...tree,
          "packages/ontology/package.json": ontology({ "@x/access-domain": "workspace:*", "@x/ui": "workspace:*" }),
          "packages/ontology/test/a.test.ts": 'import "@x/access-domain/People"\nimport "@x/ui/button"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(refused)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/ontology declares @x/access-domain, which its layer may not use",
        "err:   @x/ontology declares @x/ui, which its layer may not use",
        "err:   packages/ontology/test/a.test.ts imports @x/access-domain, which its layer may not use",
        "err:   packages/ontology/test/a.test.ts imports @x/ui, which its layer may not use"
      ])
    })
  )

  // host-09, the library's "Several models" (`@alchemy.run/domain/skills/alchemy-domain/references/layout.md`): one
  // model asks another only through its Api, never by importing its aggregates. A context's domain may read only its
  // own contract and the kernel, and its host also any context's contract, so neither may import another context's
  // domain, where that model's Api lives; the Layer that joins two models (the catalog's allowance on `Usage`'s server
  // Api, at move 3) lives in the model's Worker, an app, which may import both.
  it.effect(
    "refuses a context's domain or host another context's domain, and lets the model's Worker import both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const contextPkg: {
        (
          context: string,
          layer: string,
          options: { readonly dependencies?: Record<string, string> }
        ): (name: string) => string
        (
          name: string,
          context: string,
          layer: string,
          options: { readonly dependencies?: Record<string, string> }
        ): string
      } = dual(
        4,
        (
          name: string,
          context: string,
          layer: string,
          { dependencies = R.empty<string, string>() }: { readonly dependencies?: Record<string, string> }
        ): string => pkg(name, { family: "context", context, layer }, { dependencies })
      )
      const tree = {
        ...base,
        "packages/usage/contract/package.json": contextPkg("@x/usage-contract", "usage", "contract", {}),
        "packages/usage/domain/package.json": contextPkg("@x/usage-domain", "usage", "domain", {
          dependencies: {
            "@x/usage-contract": "workspace:*"
          }
        }),
        "packages/catalog/contract/package.json": contextPkg("@x/catalog-contract", "catalog", "contract", {})
      }
      const passing = yield* inTree(
        {
          ...tree,
          "packages/catalog/domain/package.json": contextPkg("@x/catalog-domain", "catalog", "domain", {
            dependencies: {
              "@x/catalog-contract": "workspace:*",
              "@x/kernel": "workspace:*"
            }
          }),
          "packages/catalog/domain/src/a.ts": 'import "@x/catalog-contract/Import"\nimport "@x/kernel/Ids"\n',
          "packages/catalog/host/package.json": contextPkg("@x/catalog-host", "catalog", "host", {
            dependencies: {
              "@x/catalog-domain": "workspace:*",
              "@x/usage-contract": "workspace:*"
            }
          }),
          "packages/catalog/host/src/a.ts":
            'import "@x/catalog-domain/Model"\nimport "@x/usage-contract/ModelAllowance"\n',
          "apps/model/package.json": pkg(
            "@x/model-app",
            {},
            {
              dependencies: {
                "@x/usage-domain": "workspace:*",
                "@x/catalog-host": "workspace:*",
                "@x/catalog-domain": "workspace:*"
              }
            }
          ),
          "apps/model/src/CallAllowance.ts":
            'import "@x/usage-domain/ServerApi"\nimport "@x/catalog-domain/CallAllowance"\nimport "@x/catalog-host/Host"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(passing)).toEqual(["out: check-boundaries OK  9 workspaces"])
      const refused = yield* inTree(
        {
          ...tree,
          "packages/catalog/domain/package.json": contextPkg("@x/catalog-domain", "catalog", "domain", {
            dependencies: {
              "@x/usage-domain": "workspace:*"
            }
          }),
          "packages/catalog/domain/src/a.ts": 'import "@x/usage-domain/Allowance"\n',
          "packages/catalog/host/package.json": contextPkg("@x/catalog-host", "catalog", "host", {
            dependencies: {
              "@x/usage-domain": "workspace:*"
            }
          }),
          "packages/catalog/host/src/a.ts": 'import "@x/usage-domain/ServerApi"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(refused)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/catalog-domain declares @x/usage-domain, which its layer may not use",
        "err:   packages/catalog/domain/src/a.ts imports @x/usage-domain, which its layer may not use",
        "err:   @x/catalog-host declares @x/usage-domain, which its layer may not use",
        "err:   packages/catalog/host/src/a.ts imports @x/usage-domain, which its layer may not use"
      ])
    })
  )

  // Decision 9: nothing imports the ontology package, the app and the kernel included, in its code or its tests.
  it.effect(
    "lets nothing depend on the ontology package, not even an app",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const onOntology = { "@x/ontology": "workspace:*" }
      const report = yield* inTree(
        {
          ...base,
          "packages/ontology/package.json": pkg("@x/ontology", { family: "ontology" }, {}),
          "packages/kernel/package.json": json({
            name: "@x/kernel",
            beep: { family: "kernel" },
            devDependencies: onOntology
          }),
          "packages/kernel/test/a.test.ts": 'import "@x/ontology/Lift"\n',
          "apps/shop/package.json": pkg("@x/shop", {}, { dependencies: onOntology }),
          "apps/shop/src/main.ts": 'import "@x/ontology/Lift"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/shop declares @x/ontology, which its layer may not use",
        "err:   apps/shop/src/main.ts imports @x/ontology, which its layer may not use",
        "err:   @x/kernel declares @x/ontology, which its layer may not use",
        "err:   packages/kernel/test/a.test.ts imports @x/ontology, which its layer may not use"
      ])
    })
  )

  it.effect(
    "lets nothing reach the scratchpad: not declared, not imported by name or by path, from any file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // Put together here, so the rule does not read this file as reaching into the scratchpad itself.
      const byPath = (up: string) => `import ${`"${up}scratchpad/experiments/idea/Idea.ts"`}`
      const report = yield* inTree(
        {
          ...base,
          // The scratchpad may import anything, and is never read as a workspace.
          "scratchpad/package.json": pkg(
            "@x/scratchpad",
            { family: "scratchpad" },
            { dependencies: { "@x/kernel": "workspace:*" } }
          ),
          "scratchpad/experiments/idea/Idea.ts": 'import "@x/ui/button"\nimport "left-pad"\n',
          "apps/shop/package.json": pkg(
            "@x/shop",
            { family: "app" },
            { dependencies: { "@x/scratchpad": "workspace:*" } }
          ),
          "apps/shop/src/main.ts": `import "@x/scratchpad/experiments/idea/Idea"\n${byPath("../../../")}\n`,
          "apps/shop/vite.config.ts": `${byPath("../../")}\n`,
          "apps/shop/scripts/seed.mjs": `${byPath("../../../")}\n`,
          "packages/kernel/test/a.test.ts": `${byPath("../../../")}\n`
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      const refused: {
        (specifier: string): (where: string) => string
        (where: string, specifier: string): string
      } = dual(
        2,
        (where: string, specifier: string) =>
          `err:   ${where} imports "${specifier}": nothing imports from the scratchpad. An experiment's code graduates into a package first`
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   @x/shop declares @x/scratchpad: nothing depends on the scratchpad. Move what it needs into a package",
        refused("apps/shop/src/main.ts", "@x/scratchpad/experiments/idea/Idea"),
        refused("apps/shop/src/main.ts", "../../../scratchpad/experiments/idea/Idea.ts"),
        refused("apps/shop/scripts/seed.mjs", "../../../scratchpad/experiments/idea/Idea.ts"),
        refused("apps/shop/vite.config.ts", "../../scratchpad/experiments/idea/Idea.ts"),
        refused("packages/kernel/test/a.test.ts", "../../../scratchpad/experiments/idea/Idea.ts")
      ])
    })
  )

  it.effect(
    "a repository with a scratchpad nothing reaches passes, and the scratchpad is not counted as a workspace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "scratchpad/package.json": pkg(
            "@x/scratchpad",
            { family: "scratchpad" },
            { dependencies: { "@x/kernel": "workspace:*" } }
          ),
          "scratchpad/experiments/idea/Idea.ts": 'import "@x/ui/button"\nimport "left-pad"\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual(["out: check-boundaries OK  3 workspaces"])
    })
  )

  it.effect(
    "refuses the other ways in: the root's files and manifest, an alias, an import map, a glob, a stylesheet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // Put together here, so the rule does not read this file's fixtures as its own.
      const quote = (text: string) => `"${text}"`
      const report = yield* inTree(
        {
          ...base,
          "package.json": json({
            name: "root",
            workspaces: ["apps/*", "packages/*", "scratchpad"],
            devDependencies: { "@x/scratchpad": "workspace:*" },
            imports: { "#exp/*": "./scratchpad/experiments/*" }
          }),
          "scratchpad/package.json": pkg("@x/scratchpad", { family: "scratchpad" }, {}),
          "alchemy.run.ts": `import ${quote("./scratchpad/experiments/idea/Stack.ts")}\n`,
          "apps/shop/package.json": json({
            name: "@x/shop",
            beep: { family: "app" },
            imports: { "#idea": "../../scratchpad/experiments/idea/Idea.ts" }
          }),
          "apps/shop/src/web/Page.tsx": `import ${quote("@/../../../../scratchpad/experiments/idea/Idea.ts")}\nconst all = import.meta.glob(${quote("../../../../scratchpad/experiments/**/*.ts")})\nexport { all }\n`,
          "apps/shop/src/web/index.css": `@source ${quote("../../../../scratchpad/experiments")};\n@import ${quote("../../../../scratchpad/experiments/idea/screen.css")};\n`
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      const refused: {
        (specifier: string): (where: string) => string
        (where: string, specifier: string): string
      } = dual(
        2,
        (where: string, specifier: string) =>
          `err:   ${where} imports "${specifier}": nothing imports from the scratchpad. An experiment's code graduates into a package first`
      )
      expect(printed(report)).toEqual([
        "err: check-boundaries FAIL",
        "err:   the root's package.json declares @x/scratchpad: nothing depends on the scratchpad. Move what it needs into a package",
        refused("package.json", "./scratchpad/experiments/*"),
        refused("alchemy.run.ts", "./scratchpad/experiments/idea/Stack.ts"),
        refused("apps/shop/src/web/Page.tsx", "../../../../scratchpad/experiments/**/*.ts"),
        refused("apps/shop/src/web/Page.tsx", "@/../../../../scratchpad/experiments/idea/Idea.ts"),
        refused("apps/shop/src/web/index.css", "../../../../scratchpad/experiments"),
        refused("apps/shop/src/web/index.css", "../../../../scratchpad/experiments/idea/screen.css"),
        refused("apps/shop/package.json", "../../scratchpad/experiments/idea/Idea.ts")
      ])
    })
  )

  it.effect(
    "omitted root dependency maps and an unnamed scratchpad still enforce path boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = {
        ...base,
        "package.json": json({ name: "root", workspaces: ["apps/*", "packages/*"] }),
        "scratchpad/package.json": json({ private: true })
      }
      const checked = Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      const allowed = yield* inTree(files, checked)
      expect(printed(allowed)).toEqual(["out: check-boundaries OK  3 workspaces"])
      const specifier = "./scratchpad/experiments/idea/Idea.ts"
      const refused = yield* inTree(R.set(files, "consumer.ts", `import "${specifier}"\n`), checked)
      expect(printed(refused)).toEqual([
        "err: check-boundaries FAIL",
        `err:   consumer.ts imports "${specifier}": nothing imports from the scratchpad. An experiment's code graduates into a package first`
      ])
    })
  )

  it.effect(
    "a folder of a package that is only named scratchpad is not the scratchpad",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...base,
          "scratchpad/package.json": pkg("@x/scratchpad", { family: "scratchpad" }, {}),
          "packages/ui/src/scratchpad/Note.ts": "export const note = 1\n",
          "packages/ui/src/Use.ts": 'import { note } from "./scratchpad/Note.ts"\nexport { note }\n'
        },
        Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
      )
      expect(printed(report)).toEqual(["out: check-boundaries OK  3 workspaces"])
    })
  )

  // One program type-checks a package's source with its tests, so the source alone is held by these rules.
  describe("a package's source and its tests", () => {
    const decision = "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md"

    it.effect(
      "refuses a source file that imports or references its package's tests, and lets a test import the source",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "packages/kernel/src/a.ts": 'import { b } from "../test/support/b.ts"\nexport { b }\n',
            "packages/kernel/src/c.ts": '/// <reference path="../test/globals.d.ts" />\nexport const c = 1\n',
            "packages/kernel/test/support/b.ts": "export const b = 1\n",
            "packages/kernel/test/globals.d.ts": "export {}\n",
            "packages/kernel/test/a.test.ts": 'import { b } from "../src/a.ts"\nexport { b }\n'
          },
          Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          `err:   packages/kernel/src/c.ts reaches "../test/globals.d.ts", in its package's test folder: a package's source never leans on its tests, since one program type-checks the two together (${decision})`,
          `err:   packages/kernel/src/a.ts reaches "../test/support/b.ts", in its package's test folder: a package's source never leans on its tests, since one program type-checks the two together (${decision})`
        ])
      })
    )

    it.effect(
      "refuses a global and a module by name declared under test, and reads none in a fixture's text",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "packages/kernel/test/declares.d.ts":
              'declare global {\n  interface Window { readonly mark: string }\n}\ndeclare module "effect/Schema" {\n  interface Annotations { readonly mark?: string }\n}\nexport {}\n',
            "packages/kernel/test/fixture.test.ts":
              "export const text = `declare global { interface Window { x: 1 } }`\n"
          },
          Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          `err:   packages/kernel/test/declares.d.ts declares a global (a declare global block, or a file with no import or export, whose declarations are all global): the source is type-checked in one program with its tests and would see it too (${decision}). Declare it in src if the source may use it, or give the tests a module that exports it`,
          `err:   packages/kernel/test/declares.d.ts declares the module "effect/Schema": the source is type-checked in one program with its tests and would see the declaration too (${decision}). Declare it in src if the source may use it`
        ])
      })
    )

    it.effect(
      "refuses a test file with no import or export, whose declarations are global",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "packages/kernel/test/shared.ts": "const shared = 1\n",
            "packages/kernel/test/raw.d.ts":
              'declare module "*?raw" {\n  const text: string\n  export default text\n}\n'
          },
          Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          `err:   packages/kernel/test/shared.ts declares a global (a declare global block, or a file with no import or export, whose declarations are all global): the source is type-checked in one program with its tests and would see it too (${decision}). Declare it in src if the source may use it, or give the tests a module that exports it`
        ])
      })
    )

    it.effect(
      "refuses an import of the source that only a test's module pattern types, and passes one the source declares too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const raw = 'declare module "*?raw" {\n  const text: string\n  export default text\n}\n'
        const report = yield* inTree(
          {
            ...base,
            "packages/kernel/test/raw.d.ts": raw,
            "packages/kernel/src/a.ts": 'import text from "./a.txt?raw"\nexport { text }\n',
            "packages/ui/test/raw.d.ts": raw,
            "packages/ui/src/raw.d.ts": raw,
            "packages/ui/src/b.ts": 'import text from "./b.txt?raw"\nexport { text }\n'
          },
          Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          `err:   packages/kernel/src/a.ts imports "./a.txt?raw", which only packages/kernel/test/raw.d.ts's declare module "*?raw" types: the source is type-checked in one program with its tests (${decision}). Declare "*?raw" in src as well`
        ])
      })
    )
  })

  // Tables live in each context's host, and one host may read another context's tables, and nothing else of it.
  // decision: 2026-12-03-tables-live-in-each-contexts-host
  describe("the tables' exception", () => {
    const host: {
      (options: {
        readonly dependencies?: Record<string, string>
        readonly exports?: Record<string, string>
      }): (context: string) => string
      (
        context: string,
        options: { readonly dependencies?: Record<string, string>; readonly exports?: Record<string, string> }
      ): string
    } = dual(
      2,
      (
        context: string,
        {
          dependencies = R.empty<string, string>(),
          exports = R.empty<string, string>()
        }: { readonly dependencies?: Record<string, string>; readonly exports?: Record<string, string> }
      ): string =>
        json({ name: `@x/${context}-host`, beep: { family: "context", context, layer: "host" }, dependencies, exports })
    )
    const access = {
      "packages/access/host/package.json": host("access", {
        exports: {
          "./Member": "./src/Member.table.ts",
          "./*.table": "./src/*.table.ts",
          "./AuthRelations": "./src/Auth.relations.ts",
          "./MemberDirectoryD1": "./src/MemberDirectory.adapter.ts"
        }
      })
    }
    const tree = (files: Record<string, string>) => ({
      ...base,
      "package.json": json({ name: "root", workspaces: ["apps/*", "packages/*", "packages/*/*"] }),
      ...access,
      "packages/catalog/host/package.json": host("catalog", { dependencies: { "@x/access-host": "workspace:*" } }),
      ...files
    })
    const checked = Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))

    it.effect(
      "lets a host import another context's .table.ts files, by a key of one file or by a pattern",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          tree({
            "packages/catalog/host/src/ItemRow.table.ts":
              'import { member } from "@x/access-host/Member"\nimport { organization } from "@x/access-host/Organization.table"\nexport { member, organization }\n',
            "packages/catalog/host/test/ItemRow.test.ts": 'import "@x/access-host/Member"\n'
          }),
          checked
        )
        expect(printed(report)).toEqual(["out: check-boundaries OK  5 workspaces"])
      })
    )

    it.effect(
      "refuses every other entry of that host: an adapter, its relations, its root, a type and a test's import included",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          tree({
            "packages/catalog/host/src/ItemStore.adapter.ts":
              'import { MemberDirectory } from "@x/access-host/MemberDirectoryD1"\nimport { relations } from "@x/access-host/AuthRelations"\nimport "@x/access-host"\nexport { MemberDirectory, relations }\n',
            "packages/catalog/host/src/Catalog.host.ts":
              'import type { MemberDirectory } from "@x/access-host/MemberDirectoryD1"\nexport type Directory = MemberDirectory\n',
            "packages/catalog/host/test/ItemStore.test.ts": 'import "@x/access-host/MemberDirectoryD1"\n'
          }),
          checked
        )
        const refusal = ([where, specifier]: readonly [where: string, specifier: string]) =>
          `err:   ${where} imports ${specifier}, which is not a .table.ts file: a host imports another context's host for its tables alone, so a foreign key across contexts is typed (docs/standards/tables.md, TB-3). Reach the rest through that context's contract`
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          refusal(["packages/catalog/host/src/Catalog.host.ts", "@x/access-host/MemberDirectoryD1"]),
          refusal(["packages/catalog/host/src/ItemStore.adapter.ts", "@x/access-host/MemberDirectoryD1"]),
          refusal(["packages/catalog/host/src/ItemStore.adapter.ts", "@x/access-host/AuthRelations"]),
          refusal(["packages/catalog/host/src/ItemStore.adapter.ts", "@x/access-host"]),
          refusal(["packages/catalog/host/test/ItemStore.test.ts", "@x/access-host/MemberDirectoryD1"])
        ])
      })
    )

    it.effect(
      "lets a .table.ts re-export only another .table.ts, so the exception hands on nothing else of its host",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          tree({
            "packages/access/host/src/Member.table.ts":
              'export * from "./Organization.table.ts"\nexport { organization } from "@x/access-host/Organization.table"\nexport * from "./MemberDirectory.adapter.ts"\nexport { MemberDirectory } from "@x/access-host/MemberDirectoryD1"\nimport { x } from "./MemberDirectory.adapter.ts"\nexport const member = x\n'
          }),
          checked
        )
        const refusal = (specifier: string) =>
          `err:   packages/access/host/src/Member.table.ts re-exports ${specifier}, which is not a .table.ts file: a table file hands on tables alone, since another context's host may import it (docs/standards/tables.md, TB-2 and TB-3)`
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          refusal("./MemberDirectory.adapter.ts"),
          refusal("@x/access-host/MemberDirectoryD1")
        ])
      })
    )

    it.effect(
      "is a host's alone: a domain, a contract and a web package still may not declare another context's host",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const layer = (name: string) =>
          json({
            name: `@x/catalog-${name}`,
            beep: { family: "context", context: "catalog", layer: name },
            dependencies: { "@x/access-host": "workspace:*" }
          })
        const report = yield* inTree(
          tree({
            "packages/catalog/domain/package.json": layer("domain"),
            "packages/catalog/contract/package.json": layer("contract"),
            "packages/catalog/web/package.json": layer("web"),
            "packages/catalog/web/src/Items.screen.tsx":
              'import { member } from "@x/access-host/Member"\nexport { member }\n'
          }),
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          "err:   @x/catalog-contract declares @x/access-host, which its layer may not use",
          "err:   @x/catalog-domain declares @x/access-host, which its layer may not use",
          "err:   @x/catalog-web declares @x/access-host, which its layer may not use",
          "err:   packages/catalog/web/src/Items.screen.tsx imports @x/access-host, which its layer may not use"
        ])
      })
    )
  })

  // decision: 2026-12-03-a-law-keeps-drizzle-out-of-contract-domain-kernel-and-web
  describe("Drizzle's rule", () => {
    const drizzle = { "drizzle-orm": "catalog:", "drizzle-kit": "catalog:", "@better-auth/drizzle-adapter": "catalog:" }
    const context = ([context, layer, dependencies]: readonly [
      context: string,
      layer: string,
      dependencies: Record<string, string>
    ]) => json({ name: `@x/${context}-${layer}`, beep: { family: "context", context, layer }, dependencies })
    const checked = Effect.map(boundaries(), render(BoundariesFinding.boundariesSentence))
    const root = json({ name: "root", workspaces: ["apps/*", "packages/*", "packages/*/*"] })

    const worker = {
      "package.json": root,
      "packages/foundation/browser/package.json": pkg("@beep/browser", { family: "foundation", kind: "browser" }, {}),
      "packages/drivers/pglite/package.json": json({
        name: "@beep/pglite",
        beep: { family: "drivers" },
        devDependencies: { "@effect/platform-node": "catalog:" },
        dependencies: {
          "@beep/browser": "workspace:*",
          "@electric-sql/pglite": "catalog:",
          "@effect/sql-pglite": "catalog:",
          "drizzle-orm": "catalog:",
          effect: "catalog:"
        },
        exports: { "./Database": "./src/Database.service.ts" }
      }),
      "packages/drivers/pglite/test/Database.test.ts": 'import "@effect/platform-node/NodeFileSystem"',
      "packages/drivers/pglite/src/Database.service.ts":
        'import "@beep/browser/Locks"\nimport "@beep/browser/Window"\nimport "@electric-sql/pglite"\nimport "@effect/sql-pglite/PgliteClient"\nimport "@effect/sql-pglite/PgliteMigrator"\nimport "drizzle-orm/effect-pglite"\nimport "effect/sql/SqlClient"',
      "packages/catalog/local/package.json": json({
        name: "@inventory/catalog-local",
        beep: { family: "context", context: "catalog", layer: "local" },
        dependencies: {
          "@beep/pglite": "workspace:*",
          "drizzle-orm": "catalog:",
          "@inventory/catalog-domain": "workspace:*"
        },
        exports: { "./Draft": "./src/Draft.schema.ts", "./Workspace": "./src/Workspace.browser.ts" }
      }),
      "packages/catalog/local/src/internal/draftStore.ts":
        'import "@beep/pglite/Database"\nimport "drizzle-orm"\nimport "drizzle-orm/pg-core"\nimport "@inventory/catalog-domain"',
      "packages/catalog/local/src/Workspace.browser.ts": 'import "./Draft.schema.ts"',
      "packages/catalog/domain/package.json": pkg(
        "@inventory/catalog-domain",
        { family: "context", context: "catalog", layer: "domain" },
        {}
      ),
      "packages/catalog/web/package.json": pkg(
        "@inventory/catalog-web",
        { family: "context", context: "catalog", layer: "web" },
        { dependencies: { "@inventory/catalog-local": "workspace:*" } }
      ),
      "packages/catalog/web/src/Screen.screen.tsx": 'import "@inventory/catalog-local/Workspace"',
      "apps/inventory/package.json": json({
        name: "@inventory/app",
        dependencies: { "@inventory/catalog-local": "workspace:*" }
      }),
      "apps/inventory/src/web/Start.browser.ts": 'import "@inventory/catalog-local/Draft"',
      "apps/inventory/cli/src/commands/Journey/OfflineProbe.task.ts": 'import "@inventory/catalog-local/Draft"'
    }
    it.effect(
      "opens the worker graph and the two typed local entries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(worker, checked)
        expect(printed(report)).toEqual(["out: check-boundaries OK  6 workspaces"])
      })
    )
    it.effect(
      "admits no worker shortcut through an alias, a second disk test or a journey re-export",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...worker,
            "packages/drivers/pglite/test/Other.test.ts": 'import "@effect/platform-node/NodeFileSystem"',
            "apps/inventory/package.json": json({
              name: "@inventory/app",
              dependencies: { "@inventory/catalog-local": "workspace:*" },
              imports: { "#store": "@beep/pglite/Database" }
            }),
            "apps/inventory/src/web/Start.browser.ts": 'import "#store"',
            "apps/inventory/cli/src/commands/Journey/OfflineProbe.task.ts":
              'export * from "@inventory/catalog-local/Draft"',
            "packages/catalog/local/src/Draft.schema.ts": 'import "drizzle-orm/pg-core"'
          },
          checked
        )
        const lines = A.join(printed(report), "\n")
        expect(lines).toContain("Other.test.ts imports @effect/platform-node/NodeFileSystem")
        expect(lines).toContain("Start.browser.ts imports @beep/pglite/Database")
        expect(lines).toContain("OfflineProbe.task.ts imports @inventory/catalog-local/Draft")
        expect(lines).toContain("Draft.schema.ts imports drizzle-orm/pg-core")
      })
    )
    it.effect(
      "keeps disk tests out of source and rejects extra storage exports and build dependencies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...worker,
            "packages/drivers/pglite/src/Database.service.ts":
              'import "@effect/platform-node/NodeFileSystem"\nimport "@beep/browser/PageRuntime"',
            "packages/catalog/local/package.json": json({
              name: "@inventory/catalog-local",
              beep: { family: "context", context: "catalog", layer: "local" },
              dependencies: { "drizzle-kit": "catalog:", "@beep/d1": "workspace:*" },
              exports: { "./Workspace": "./src/internal/draftStore.ts", "./Raw": "./src/Raw.browser.ts" }
            })
          },
          checked
        )
        const lines = A.join(printed(report), "\n")
        expect(lines).toContain("Database.service.ts imports @effect/platform-node/NodeFileSystem")
        expect(lines).toContain("Database.service.ts imports @beep/browser/PageRuntime")
        for (const entry of ["drizzle-kit", "@beep/d1", "./Workspace", "./Raw"])
          expect(lines).toContain(`@inventory/catalog-local declares ${entry}`)
      })
    )
    it.effect(
      "refuses screen SQL, domain storage, server and Node imports, driver subpaths and leaking barrels",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const refusals = [
          "@inventory/catalog-host/Item.table",
          "@beep/d1/D1",
          "drizzle-kit",
          "drizzle-orm/pglite/migrator",
          "@effect/sql-pglite/PgliteMigrator",
          "node:fs",
          "@effect/platform-node/NodeFileSystem",
          "@beep/pglite/Private"
        ]
        const report = yield* inTree(
          {
            ...worker,
            "packages/catalog/local/src/internal/draftStore.ts": A.join(
              A.map(refusals, (entry) => `import "${entry}"`),
              "\n"
            ),
            "packages/catalog/web/src/Screen.screen.tsx":
              'import "effect/sql/SqlClient"\nimport "drizzle-orm"\nimport "@beep/pglite/Database"',
            "packages/catalog/domain/src/Rule.rules.ts": 'import "@inventory/catalog-local/Workspace"',
            "packages/catalog/local/src/Workspace.browser.ts":
              'export * from "@beep/pglite/Database"\nexport * from "./internal/draftStore.ts"',
            "packages/drivers/pglite/src/Database.service.ts": 'export * from "@effect/sql-pglite/PgliteClient"',
            "apps/inventory/src/web/Start.browser.ts": 'import "@inventory/catalog-local/Store"',
            "apps/inventory/cli/src/commands/Journey/OfflineProbe.task.ts":
              'import "@inventory/catalog-local/Workspace"',
            "apps/inventory/src/server/Local.ts": 'import "@inventory/catalog-local/Draft"'
          },
          checked
        )
        const lines = A.join(printed(report), "\n")
        for (const entry of refusals) expect(lines).toContain(`draftStore.ts imports ${entry}`)
        for (const entry of ["effect/sql/SqlClient", "drizzle-orm", "@beep/pglite/Database"])
          expect(lines).toContain(`Screen.screen.tsx imports ${entry}`)
        expect(lines).toContain("Rule.rules.ts imports @inventory/catalog-local/Workspace")
        expect(lines).toContain("Workspace.browser.ts imports @beep/pglite/Database")
        expect(lines).toContain("Workspace.browser.ts imports ./internal/draftStore.ts")
        expect(lines).toContain("Database.service.ts imports @effect/sql-pglite/PgliteClient")
        expect(lines).toContain("Start.browser.ts imports @inventory/catalog-local/Store")
        expect(lines).toContain("OfflineProbe.task.ts imports @inventory/catalog-local/Workspace")
        expect(lines).toContain("Local.ts imports @inventory/catalog-local/Draft")
      })
    )
    it.effect(
      "lets only the private worker read the inventory feed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const client = "@electric-sql/client"
        const local = {
          "packages/catalog/local/package.json": json({
            name: "@inventory/catalog-local",
            beep: { family: "context", context: "catalog", layer: "local" },
            dependencies: {
              "@beep/pglite": "workspace:*",
              "drizzle-orm": "catalog:",
              "@inventory/catalog-domain": "workspace:*",
              [client]: "catalog:"
            },
            exports: { "./Draft": "./src/Draft.schema.ts", "./Workspace": "./src/Workspace.browser.ts" }
          }),
          "packages/catalog/local/src/internal/inventoryFeed.ts": `import "${client}"`
        }
        const held = yield* inTree({ ...worker, ...local }, checked)
        expect(printed(held)).toEqual(["out: check-boundaries OK  6 workspaces"])
        const elsewhere = [
          "packages/catalog/local/src/Workspace.browser.ts",
          "packages/catalog/web/src/Screen.screen.tsx",
          "packages/catalog/domain/src/Rule.rules.ts",
          "packages/drivers/pglite/src/Database.service.ts",
          "apps/inventory/src/web/Start.browser.ts",
          "apps/inventory/src/server/Feed.ts"
        ]
        const report = yield* inTree(
          {
            ...worker,
            ...local,
            ...R.fromEntries(A.map(elsewhere, (file) => [file, `import "${client}"`])),
            "packages/drivers/pglite/package.json": json({
              name: "@beep/pglite",
              beep: { family: "drivers" },
              dependencies: { [client]: "catalog:" },
              exports: { "./Database": "./src/Database.service.ts" }
            }),
            "apps/inventory/package.json": json({ name: "@inventory/app", dependencies: { [client]: "catalog:" } })
          },
          checked
        )
        const lines = A.join(printed(report), "\n")
        for (const file of elsewhere) expect(lines).toContain(`${file} imports ${client}`)
        for (const name of ["@beep/pglite", "@inventory/app"]) expect(lines).toContain(`${name} declares ${client}`)
      })
    )
    it.effect(
      "lets the three drivers, a host, an app's server and cli and its drizzle.config.ts declare and import it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/drivers/d1/package.json": json({
              name: "@beep/d1",
              beep: { family: "drivers" },
              dependencies: drizzle
            }),
            "packages/drivers/d1/src/Drizzle.service.ts": 'import { sql } from "drizzle-orm"\nexport { sql }\n',
            "packages/drivers/better-auth/package.json": json({
              name: "@beep/better-auth",
              beep: { family: "drivers" },
              dependencies: drizzle
            }),
            "packages/drivers/better-auth/src/Auth.service.ts":
              'import { drizzleAdapter } from "@better-auth/drizzle-adapter"\nexport { drizzleAdapter }\n',
            "packages/drivers/postgres/package.json": json({
              name: "@beep/postgres",
              beep: { family: "drivers" },
              dependencies: drizzle
            }),
            "packages/drivers/postgres/src/Postgres.service.ts":
              'import { sql } from "drizzle-orm/pg-core"\nexport { sql }\n',
            "packages/catalog/host/package.json": context(["catalog", "host", drizzle]),
            "packages/catalog/host/src/ItemRow.table.ts":
              'import { sqliteTable } from "drizzle-orm/sqlite-core"\nexport const itemRow = sqliteTable\n',
            "packages/catalog/host/test/ItemRow.test.ts": 'import "drizzle-orm"\n',
            "apps/shop/package.json": json({ name: "@x/shop", dependencies: drizzle }),
            "apps/shop/src/server/Db.service.ts": 'import "drizzle-orm/d1"\n',
            "apps/shop/drizzle.config.ts": 'import { defineConfig } from "drizzle-kit"\nexport default defineConfig\n'
          },
          checked
        )
        expect(printed(report)).toEqual(["out: check-boundaries OK  8 workspaces"])
      })
    )

    it.effect(
      "refuses it in a contract, a domain, the kernel, a web package, an app's screens and a package's configuration, a type included",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/kernel/package.json": json({
              name: "@x/kernel",
              beep: { family: "kernel" },
              dependencies: drizzle
            }),
            "packages/kernel/src/Ids.id.ts": 'import type { SQL } from "drizzle-orm"\nexport type Q = SQL\n',
            "packages/catalog/contract/package.json": context(["catalog", "contract", {}]),
            "packages/catalog/contract/src/Item.read.ts":
              'import { sqliteTable } from "drizzle-orm/sqlite-core"\nexport { sqliteTable }\n',
            "packages/catalog/domain/package.json": context(["catalog", "domain", {}]),
            "packages/catalog/domain/vite.config.ts": 'import "drizzle-kit"\n',
            "packages/catalog/web/package.json": context(["catalog", "web", {}]),
            "packages/catalog/web/src/Items.screen.tsx": 'import "@better-auth/drizzle-adapter"\n',
            "apps/shop/package.json": json({ name: "@x/shop", dependencies: drizzle }),
            "apps/shop/src/web/Items.screen.tsx": 'import "drizzle-orm"\n'
          },
          checked
        )
        const outside = ([where, imported]: readonly [where: string, imported: string]) =>
          `err:   ${where} imports ${imported}: Drizzle is imported only in @beep/d1, @beep/better-auth, @beep/postgres, a host, an app's src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4). Here a stored row is its row schema, an Effect Schema; its table goes in its context's host, as <Name>.table.ts`
        const declares = ([name, dependency]: readonly [name: string, dependency: string]) =>
          `err:   ${name} declares ${dependency}: only @beep/d1, @beep/better-auth, @beep/postgres, a host and an app declare Drizzle (docs/standards/tables.md, TB-4). Take it out, and name a stored row by its row schema, an Effect Schema`
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          outside(["apps/shop/src/web/Items.screen.tsx", "drizzle-orm"]),
          outside(["packages/catalog/contract/src/Item.read.ts", "drizzle-orm"]),
          outside(["packages/catalog/domain/vite.config.ts", "drizzle-kit"]),
          outside(["packages/catalog/web/src/Items.screen.tsx", "@better-auth/drizzle-adapter"]),
          declares(["@x/kernel", "drizzle-orm"]),
          declares(["@x/kernel", "drizzle-kit"]),
          declares(["@x/kernel", "@better-auth/drizzle-adapter"]),
          outside(["packages/kernel/src/Ids.id.ts", "drizzle-orm"])
        ])
      })
    )

    const outside = ([where, imported]: readonly [where: string, imported: string]) =>
      `err:   ${where} imports ${imported}: Drizzle is imported only in @beep/d1, @beep/better-auth, @beep/postgres, a host, an app's src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4). Here a stored row is its row schema, an Effect Schema; its table goes in its context's host, as <Name>.table.ts`
    const declares = ([name, dependency]: readonly [name: string, dependency: string]) =>
      `err:   ${name} declares ${dependency}: only @beep/d1, @beep/better-auth, @beep/postgres, a host and an app declare Drizzle (docs/standards/tables.md, TB-4). Take it out, and name a stored row by its row schema, an Effect Schema`

    it.effect(
      "reads a # alias through its package.json, and refuses a map to Drizzle where Drizzle may not be declared",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/catalog/domain/package.json": json({
              name: "@x/catalog-domain",
              beep: { family: "context", context: "catalog", layer: "domain" },
              imports: { "#dz": "drizzle-orm/sqlite-core", "#own/*": "./src/*" }
            }),
            "packages/catalog/domain/src/Hash.rules.ts": 'export * from "#dz"\nexport * from "#own/Item.rules.ts"\n',
            "apps/shop/package.json": json({
              name: "@x/shop",
              dependencies: drizzle,
              imports: { "#db": { types: "./src/x.ts", default: "drizzle-orm/d1" } }
            }),
            "apps/shop/src/web/Db.browser.ts": 'import "#db"\n',
            "apps/shop/src/server/Db.service.ts": 'import "#db"\n'
          },
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          outside(["apps/shop/src/web/Db.browser.ts", "drizzle-orm"]),
          declares(["@x/catalog-domain", "drizzle-orm"]),
          outside(["packages/catalog/domain/src/Hash.rules.ts", "drizzle-orm"])
        ])
      })
    )

    it.effect(
      "refuses the entries that load Drizzle: Better Auth's adapters/drizzle and Alchemy's Better Auth Drizzle layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "apps/shop/package.json": json({
              name: "@x/shop",
              dependencies: { "better-auth": "catalog:", "@alchemy.run/better-auth": "catalog:" }
            }),
            "apps/shop/src/web/Preload.browser.ts":
              'export { drizzleAdapter } from "better-auth/adapters/drizzle"\nimport "better-auth/adapters/memory"\n',
            "apps/shop/src/web/Auth.browser.ts": 'import "@alchemy.run/better-auth/Drizzle"\n',
            "apps/shop/src/server/Auth.service.ts":
              'import "better-auth/adapters/drizzle"\nimport "@alchemy.run/better-auth/Drizzle"\n'
          },
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          outside(["apps/shop/src/web/Auth.browser.ts", "@alchemy.run/better-auth/Drizzle"]),
          outside(["apps/shop/src/web/Preload.browser.ts", "better-auth/adapters/drizzle"])
        ])
      })
    )

    it.effect(
      "reads every code file of a package, in any folder but node_modules, and a plain require()",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/catalog/domain/package.json": context(["catalog", "domain", {}]),
            "packages/catalog/domain/lib/Dz.ts": 'export * from "drizzle-orm/sqlite-core"\n',
            "packages/catalog/domain/src/Lib.rules.ts": 'export * from "../lib/Dz.ts"\n',
            "packages/catalog/domain/src/Plain.js": 'module.exports = require("drizzle-kit")\n',
            "packages/catalog/domain/src/Required.rules.ts":
              'declare const require: (m: string) => unknown\nexport const a = require("drizzle-orm")\n',
            "packages/catalog/domain/stories/Item.stories.tsx": 'import "drizzle-orm"\n',
            "packages/catalog/domain/node_modules/x/index.ts": 'import "drizzle-orm"\n',
            "packages/catalog/domain/.cache/x.ts": 'import "drizzle-orm"\n'
          },
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          outside(["packages/catalog/domain/src/Required.rules.ts", "drizzle-orm"]),
          outside(["packages/catalog/domain/lib/Dz.ts", "drizzle-orm"]),
          outside(["packages/catalog/domain/stories/Item.stories.tsx", "drizzle-orm"]),
          outside(["packages/catalog/domain/src/Plain.js", "drizzle-kit"])
        ])
      })
    )

    it.effect(
      "holds at the repository's root: its files import no Drizzle, and its package.json declares none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": json({
              name: "root",
              workspaces: ["apps/*", "packages/*", "packages/*/*"],
              devDependencies: { "drizzle-kit": "catalog:" },
              catalog: { "drizzle-orm": "1.0.0-rc.6" }
            }),
            "alchemy.run.ts": 'import { sql } from "drizzle-orm"\nexport { sql }\n'
          },
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          declares(["the root's package.json", "drizzle-kit"]),
          outside(["alchemy.run.ts", "drizzle-orm"])
        ])
      })
    )

    const hostOutside = ([where, specifier]: readonly [where: string, specifier: string]) =>
      `err:   ${where} imports ${specifier}, an entry of a host, which loads Drizzle: the app imports a host, a type included, only on its server side, its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and anywhere in apps/model/ (docs/standards/tables.md, TB-4). Move this file there, or reach the context through its contract, its domain or its web package`
    const browserHalf = ([where, specifier]: readonly [where: string, specifier: string]) =>
      `err:   ${where} imports ${specifier}: the app's browser code, outside its server side (its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and anywhere in apps/model/), imports only a driver's browser half (@beep/better-auth/Client, @beep/better-auth/ClientSchema), since the rest of @beep/d1, @beep/better-auth and @beep/postgres runs on Drizzle (docs/standards/tables.md, TB-4). Move this file to the server side, or in the browser write one of the browser half's entries`
    const tableOutside = ([where, specifier, ending]: readonly [where: string, specifier: string, ending: string]) =>
      `err:   ${where} imports ${specifier}, a .${ending}.ts file, which loads Drizzle: the app reads a host's tables only in its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4)`
    const accessHost = json({
      name: "@x/access-host",
      beep: { family: "context", context: "access", layer: "host" },
      exports: {
        "./*.table": "./src/*.table.ts",
        "./AuthRelations": "./src/Auth.relations.ts",
        "./*.adapter": "./src/*.adapter.ts"
      }
    })
    const drivers = {
      "packages/drivers/d1/package.json": json({
        name: "@beep/d1",
        beep: { family: "drivers" },
        exports: { "./D1": "./src/D1.service.ts", "./Drizzle": "./src/Drizzle.service.ts" }
      }),
      "packages/drivers/better-auth/package.json": json({
        name: "@beep/better-auth",
        beep: { family: "drivers" },
        exports: {
          "./Client": "./src/Client.ts",
          "./ClientSchema": "./src/ClientSchema.ts",
          "./BetterAuth": "./src/BetterAuth.service.ts",
          "./Drizzle": "./src/Drizzle.service.ts"
        }
      })
    }
    const appDependencies = {
      "@x/access-host": "workspace:*",
      "@beep/d1": "workspace:*",
      "@beep/better-auth": "workspace:*"
    }

    it.effect(
      "keeps a host out of the app's browser code, its tables included, and a Drizzle driver's server half out of a web package",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/access/host/package.json": accessHost,
            ...drivers,
            "packages/access/web/package.json": context(["access", "web", { "@beep/better-auth": "workspace:*" }]),
            "packages/access/web/src/Auth.browser.ts":
              'import "@beep/better-auth/Client"\nimport "@beep/better-auth/Drizzle"\n',
            "apps/shop/package.json": json({ name: "@x/shop", dependencies: { "@x/access-host": "workspace:*" } }),
            "apps/shop/src/web/Preload.browser.ts":
              'export * as t from "@x/access-host/Member.table"\nimport "@x/access-host/AuthRelations"\n',
            "apps/shop/src/server/Db.service.ts": 'import "@x/access-host/Member.table"\n'
          },
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          hostOutside(["apps/shop/src/web/Preload.browser.ts", "@x/access-host/Member.table"]),
          hostOutside(["apps/shop/src/web/Preload.browser.ts", "@x/access-host/AuthRelations"]),
          "err:   packages/access/web/src/Auth.browser.ts imports @beep/better-auth/Drizzle: a web package imports only a driver's browser half (@beep/better-auth/Client, @beep/better-auth/ClientSchema), since the rest of @beep/d1, @beep/better-auth and @beep/postgres runs on Drizzle (docs/standards/tables.md, TB-4)"
        ])
      })
    )

    // decision: 2026-12-03-the-app-imports-a-host-only-on-its-server-side
    // The app imports a host only on its server side, and its browser code takes a
    // Drizzle driver's browser half alone. Before both, this test pinned a host's adapter and a driver's server half as
    // passing in the app's browser code.
    it.effect(
      "refuses a host's adapter and a driver's server half in the app's browser code, a type, a test, an alias and its configuration included",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/access/host/package.json": accessHost,
            ...drivers,
            "apps/shop/package.json": json({
              name: "@x/shop",
              dependencies: appDependencies,
              imports: { "#auth": "@beep/better-auth/BetterAuth", "#client": "@beep/better-auth/Client" }
            }),
            "apps/shop/src/web/Preload.browser.ts":
              'import "@x/access-host/Member.adapter"\nimport "@beep/d1/Drizzle"\nimport "@beep/better-auth/Drizzle"\nimport "@beep/d1"\n',
            "apps/shop/src/web/Session.atoms.ts":
              'import type { Member } from "@x/access-host/Member.adapter"\nimport type { D1 } from "@beep/d1/D1"\nexport type T = [Member, D1]\n',
            "apps/shop/src/web/Alias.browser.ts": 'import "#auth"\nimport "#client"\n',
            // The browser half passes: the client and its schema.
            "apps/shop/src/web/Client.browser.ts":
              'import "@beep/better-auth/Client"\nimport { BetterAuthRefused } from "@beep/better-auth/ClientSchema"\nexport { BetterAuthRefused }\n',
            "apps/shop/test/web/Session.test.ts":
              'import "@beep/better-auth/BetterAuth"\nimport "@beep/better-auth/Client"\n',
            "apps/shop/vite.config.ts": 'import "@x/access-host/Member.adapter"\nimport "@beep/d1/D1"\n'
          },
          checked
        )
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          browserHalf(["apps/shop/src/web/Alias.browser.ts", "@beep/better-auth/BetterAuth"]),
          hostOutside(["apps/shop/src/web/Preload.browser.ts", "@x/access-host/Member.adapter"]),
          browserHalf(["apps/shop/src/web/Preload.browser.ts", "@beep/d1/Drizzle"]),
          browserHalf(["apps/shop/src/web/Preload.browser.ts", "@beep/better-auth/Drizzle"]),
          browserHalf(["apps/shop/src/web/Preload.browser.ts", "@beep/d1"]),
          hostOutside(["apps/shop/src/web/Session.atoms.ts", "@x/access-host/Member.adapter"]),
          browserHalf(["apps/shop/src/web/Session.atoms.ts", "@beep/d1/D1"]),
          browserHalf(["apps/shop/test/web/Session.test.ts", "@beep/better-auth/BetterAuth"]),
          hostOutside(["apps/shop/vite.config.ts", "@x/access-host/Member.adapter"]),
          browserHalf(["apps/shop/vite.config.ts", "@beep/d1/D1"])
        ])
      })
    )

    // The app's server side is its server source folder, its CLI and drizzle.config.ts, the inventory app's server
    // tests and all of the model app. A host and a driver's server half pass there and nowhere else.
    it.effect(
      "lets the app import a host and a driver's server half on its server side, and refuses its neighbours",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const reads =
          'import "@x/access-host/Member.adapter"\nimport type { D1 } from "@beep/d1/D1"\nexport type T = D1\n'
        const app = (name: string) => json({ name, dependencies: appDependencies })
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/access/host/package.json": accessHost,
            ...drivers,
            "apps/inventory/package.json": app("@x/inventory"),
            "apps/inventory/src/server/Db.service.ts": reads,
            "apps/inventory/cli/Db.command.ts": reads,
            "apps/inventory/drizzle.config.ts": reads,
            "apps/inventory/test/server/Store.slow.test.ts": reads,
            "apps/inventory/test/server/support/app.ts": reads,
            "apps/inventory/src/web/Items.screen.tsx": reads,
            "apps/inventory/src/api/v1/Api.contract.ts": reads,
            "apps/inventory/test/web/Grid.test.ts": reads,
            "apps/inventory/test/serverless/Edge.test.ts": reads,
            "apps/inventory/test/Unit.test.ts": reads,
            "apps/model/package.json": app("@x/model"),
            "apps/model/src/Catalog.host.ts": reads,
            "apps/model/test/support/signIn.ts": reads,
            "apps/model/vitest.config.ts": reads,
            "apps/modeling/package.json": app("@x/modeling"),
            "apps/modeling/src/Main.ts": reads,
            "apps/shop/package.json": app("@x/shop"),
            "apps/shop/test/server/Store.test.ts": reads,
            "apps/shop/src/server/Db.service.ts": reads
          },
          checked
        )
        const both = (where: string) => [
          hostOutside([where, "@x/access-host/Member.adapter"]),
          browserHalf([where, "@beep/d1/D1"])
        ]
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          ...both("apps/inventory/src/api/v1/Api.contract.ts"),
          ...both("apps/inventory/src/web/Items.screen.tsx"),
          ...both("apps/inventory/test/Unit.test.ts"),
          ...both("apps/inventory/test/serverless/Edge.test.ts"),
          ...both("apps/inventory/test/web/Grid.test.ts"),
          ...both("apps/modeling/src/Main.ts"),
          ...both("apps/shop/test/server/Store.test.ts")
        ])
      })
    )

    // decision: 2026-12-03-drizzle-is-allowed-in-the-apps-server-tests-and-the-model-worker
    // The app's server tests (its parity test) and the model Worker's source (its Alchemy Better Auth layer) may import
    // Drizzle and a host's tables, and no wider. The model app's tests may import a host, but not its tables.
    it.effect(
      "lets apps/inventory/test/server/ and apps/model/src/ import Drizzle and a host's tables, and refuses their neighbours",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const reads = 'import "drizzle-orm"\nimport "@x/access-host/Member.table"\n'
        const report = yield* inTree(
          {
            ...base,
            "package.json": root,
            "packages/access/host/package.json": json({
              name: "@x/access-host",
              beep: { family: "context", context: "access", layer: "host" },
              exports: { "./*.table": "./src/*.table.ts" }
            }),
            "apps/inventory/package.json": json({
              name: "@x/inventory",
              dependencies: { ...drizzle, "@x/access-host": "workspace:*" }
            }),
            "apps/inventory/test/server/Parity.test.ts": reads,
            "apps/inventory/test/server/support/tables.ts": reads,
            "apps/inventory/test/web/Grid.test.ts": reads,
            "apps/inventory/test/serverless/Edge.test.ts": reads,
            "apps/inventory/test/Unit.test.ts": reads,
            "apps/inventory/src/web/Items.screen.tsx": reads,
            "apps/model/package.json": json({
              name: "@x/model",
              dependencies: { ...drizzle, "@x/access-host": "workspace:*", "@alchemy.run/better-auth": "catalog:" }
            }),
            "apps/model/src/SignIn.layer.ts": `${reads}import "@alchemy.run/better-auth/Drizzle"\n`,
            "apps/model/src/auth/Tables.ts": reads,
            "apps/model/test/SignIn.test.ts": reads,
            "apps/shop/package.json": json({
              name: "@x/shop",
              dependencies: { ...drizzle, "@x/access-host": "workspace:*" }
            }),
            "apps/shop/test/server/Parity.test.ts": reads,
            "apps/shop/src/Main.ts": reads
          },
          checked
        )
        const both = (where: string) => [
          outside([where, "drizzle-orm"]),
          hostOutside([where, "@x/access-host/Member.table"])
        ]
        expect(printed(report)).toEqual([
          "err: check-boundaries FAIL",
          ...both("apps/inventory/src/web/Items.screen.tsx"),
          ...both("apps/inventory/test/Unit.test.ts"),
          ...both("apps/inventory/test/serverless/Edge.test.ts"),
          ...both("apps/inventory/test/web/Grid.test.ts"),
          outside(["apps/model/test/SignIn.test.ts", "drizzle-orm"]),
          tableOutside(["apps/model/test/SignIn.test.ts", "@x/access-host/Member.table", "table"]),
          ...both("apps/shop/src/Main.ts"),
          ...both("apps/shop/test/server/Parity.test.ts")
        ])
      })
    )
  })
})
