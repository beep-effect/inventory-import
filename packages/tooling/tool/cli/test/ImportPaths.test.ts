/**
 * The paths and React's names of `laws imports` (`docs/standards/imports.md`, IM-4, IM-5, IM-7 and IM-8): each fault
 * as its sentence, and the file the repair writes.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Str from "effect/String"

import { ImportFault, RepairLeft } from "../src/commands/Laws/EffectImports.schema.ts"
import type { Layout } from "../src/commands/Laws/internal/importPathsCode.ts"
import { judgePaths, repairPaths } from "../src/commands/Laws/internal/importPathsCode.ts"

const layout: Layout = {
  packages: [
    {
      name: "@x/review",
      dir: "packages/review",
      exports: {
        "./package.json": "./package.json",
        "./Kept": "./src/Kept.atoms.ts",
        "./*.port": "./src/*.port.ts",
        "./fixtures/*": "./test/fixtures/*.ts"
      }
    },
    { name: "@x/ui", dir: "packages/foundation/ui-system/ui", exports: { "./components/*": "./src/components/*.tsx" } },
    { name: "@x/shop", dir: "apps/shop", exports: { "./Main": "./src/Main.ts" } }
  ],
  files: HashSet.fromIterable([
    "packages/review/src/Kept.atoms.ts",
    "packages/review/src/Item/ItemStore.port.ts",
    "packages/review/src/internal/sizing.ts",
    "packages/review/test/fixtures/jobs.ts",
    "packages/foundation/ui-system/ui/src/components/button.tsx",
    "apps/shop/src/Main.ts",
    "apps/shop/src/web/Preload.browser.ts",
    "apps/shop/src/web/lib/Api.runtime.ts",
    "apps/shop/src/web/lib/Actor.atoms.ts",
    "apps/shop/src/web/components/Shell.component.tsx"
  ]),
  web: "apps/shop/src/web",
  aliased: ["packages/foundation/ui-system/ui/src/components/"]
}

// The statements are put together from two halves, so the rule does not read this file's fixtures as its imports.
const from: {
  (source: string): (clause: string) => string
  (clause: string, source: string): string
} = dual(2, (clause: string, source: string): string => `import ${clause} from "${source}"`)
const lines = (all: ReadonlyArray<string>) => `${A.join(all, "\n")}\n`
const said: {
  (source: string): (file: string) => ReadonlyArray<string>
  (file: string, source: string): ReadonlyArray<string>
} = dual(2, (file: string, source: string): ReadonlyArray<string> =>
  A.map(judgePaths(layout)(file, source), (hit) => ImportFault.faultSentence(hit.fault))
)
type Written = { readonly text: string; readonly left: ReadonlyArray<RepairLeft> }

const written: {
  (source: string): (file: string) => Written
  (file: string, source: string): Written
} = dual(2, (file: string, source: string): Written => repairPaths(layout)(file, source))

describe("laws imports, IM-4: a test imports its package by name", () => {
  const test = "packages/review/test/Kept.test.ts"

  it("refuses ../src/ to an exported file, by its key or a pattern, and writes the name", () => {
    const source = lines([
      from("{ kept }", "../src/Kept.atoms.ts"),
      from("{ ItemStore }", "../src/Item/ItemStore.port.ts")
    ])
    expect(said(test, source)).toEqual([
      'test-relative: "../src/Kept.atoms.ts" is a file the package exports. Write: "@x/review/Kept" (imports.md, IM-4)',
      'test-relative: "../src/Item/ItemStore.port.ts" is a file the package exports. Write: "@x/review/Item/ItemStore.port" (imports.md, IM-4)'
    ])
    expect(written(test, source).text).toBe(
      lines([from("{ kept }", "@x/review/Kept"), from("{ ItemStore }", "@x/review/Item/ItemStore.port")])
    )
  })

  it("passes a file the package does not export, a fixture beside the test, and an app's test", () => {
    const source = lines([from("{ plan }", "../src/internal/sizing.ts"), from("{ jobs }", "./fixtures/jobs.ts")])
    expect(said(test, source)).toEqual([])
    expect(said("apps/shop/test/Main.test.ts", lines([from("{ main }", "../src/Main.ts")]))).toEqual([])
  })
})

describe("laws imports, IM-5: inside a package, a relative path", () => {
  it("refuses the package's own name in its src and writes the path to the file", () => {
    const file = "packages/review/src/internal/grid.ts"
    const source = lines([from("{ kept }", "@x/review/Kept")])
    expect(said(file, source)).toEqual([
      `own-name: "@x/review/Kept" is this package's own name. Write: "../Kept.atoms.ts" (imports.md, IM-5)`
    ])
    expect(written(file, source).text).toBe(lines([from("{ kept }", "../Kept.atoms.ts")]))
  })

  it("passes the shadcn components' aliases and a test's import of its package", () => {
    expect(
      said(
        "packages/foundation/ui-system/ui/src/components/dialog.tsx",
        lines([from("{ Button }", "@x/ui/components/button")])
      )
    ).toEqual([])
    expect(said("packages/review/test/a.test.ts", lines([from("{ kept }", "@x/review/Kept")]))).toEqual([])
  })
})

describe("laws imports, IM-7: React and react-dom whole", () => {
  const file = "packages/review/src/Grid.component.tsx"

  it("refuses names picked out of react and writes each use through React", () => {
    const source = lines([
      from("{ Fragment, useId }", "react"),
      from("type { ReactNode }", "react"),
      from("{ createPortal }", "react-dom"),
      "export const Grid = (props: { readonly children: ReactNode }) => {",
      "  const id = useId()",
      "  const parts = { useId }",
      "  return createPortal(<Fragment key={id}>{props.children}</Fragment>, document.body)",
      "}"
    ])
    expect(said(file, source)).toEqual([
      `react-named: Fragment, useId from "react". Write: ${from("* as React", "react")} and React.Fragment (imports.md, IM-7)`,
      `react-named: ReactNode from "react". Write: ${from("type * as React", "react")} and React.ReactNode (imports.md, IM-7)`,
      `react-named: createPortal from "react-dom". Write: ${from("* as ReactDOM", "react-dom")} and ReactDOM.createPortal (imports.md, IM-7)`
    ])
    expect(written(file, source)).toEqual({
      text: lines([
        from("* as React", "react"),
        from("* as ReactDOM", "react-dom"),
        "export const Grid = (props: { readonly children: React.ReactNode }) => {",
        "  const id = React.useId()",
        "  const parts = { useId: React.useId }",
        "  return ReactDOM.createPortal(<React.Fragment key={id}>{props.children}</React.Fragment>, document.body)",
        "}"
      ]),
      left: []
    })
  })

  it("writes a type-only import whole as a type import, and names a namespace under another name", () => {
    const types = lines([from("type { ReactNode }", "react"), "export type Slot = ReactNode"])
    expect(written("packages/review/src/Slot.ts", types).text).toBe(
      lines([from("type * as React", "react"), "export type Slot = React.ReactNode"])
    )
    expect(said(file, lines([from("* as R", "react")]))).toEqual([
      `alias: "react" as R. Write: ${from("* as React", "react")}`
    ])
    expect(said(file, lines([from("* as React", "react"), from("* as ReactDOMClient", "react-dom/client")]))).toEqual(
      []
    )
  })

  it("leaves a name declared again, and a comment inside the import, for a person", () => {
    const again = lines([from("{ useId }", "react"), "export const f = () => { const useId = 1; return useId }"])
    expect(A.map(written(file, again).left, RepairLeft.leftSentence)).toEqual([
      "useId is declared again inside the file: rename its uses to React.useId by hand"
    ])
    const commented = lines([
      "import {",
      "  // why this hook stays",
      // The directive is built, so the law against turned-off checks does not read it as one of ours.
      `  // ${Str.trim("oxlint-disable-next-line no-restricted-imports")}`,
      "  useContext",
      '} from "react"',
      "export const f = () => useContext"
    ])
    expect(written(file, commented)).toEqual({
      text: commented,
      left: [RepairLeft.cases.Commented.make({})]
    })
  })
})

describe("laws imports, IM-8: @/ when an import leaves its folder", () => {
  const file = "apps/shop/src/web/lib/Actor.atoms.ts"

  it("writes @/ without the extension out of the folder, and ./ with it beside", () => {
    const source = lines([
      from("{ preload }", "../Preload.browser.ts"),
      from("{ api }", "@/lib/Api.runtime"),
      from("{ Shell }", "@/components/Shell.component.tsx")
    ])
    expect(said(file, source)).toEqual([
      'app-path: "../Preload.browser.ts". Write: "@/Preload.browser": from @/ without its extension when it leaves its folder, ./ with it beside (imports.md, IM-8)',
      'app-path: "@/lib/Api.runtime". Write: "./Api.runtime.ts": from @/ without its extension when it leaves its folder, ./ with it beside (imports.md, IM-8)',
      'app-path: "@/components/Shell.component.tsx". Write: "@/components/Shell.component": from @/ without its extension when it leaves its folder, ./ with it beside (imports.md, IM-8)'
    ])
    expect(written(file, source).text).toBe(
      lines([
        from("{ preload }", "@/Preload.browser"),
        from("{ api }", "./Api.runtime.ts"),
        from("{ Shell }", "@/components/Shell.component")
      ])
    )
  })

  it("passes a path out of the web code, which @/ does not name, and one into a folder below", () => {
    const source = lines([
      from("{ Api }", "../../api/v1/Api.contract.ts"),
      from("{ Shell }", "./components/Shell.component.tsx")
    ])
    expect(said("apps/shop/src/web/Root.tsx", source)).toEqual([])
  })
})
