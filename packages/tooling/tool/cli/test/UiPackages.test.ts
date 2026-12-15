/**
 * Which files are UI and which are vendored (`uiPackages.ts`): a UI package is read
 * from what its workspace declares, so a new slice's web package is UI with no edit here, the kit and the form package
 * are told from modeling by their family, an app is UI in its `web` source folder only, and the kit's vendored folders are one
 * list every law that leaves them out reads.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { throwLeftOut } from "../src/commands/Laws/Throw.check.ts"
import { isSourceModule } from "../src/commands/Laws/internal/idiomsCode.ts"
import {
  fastRefreshLeftOut,
  isUiFile,
  isVendoredUi,
  screenFolders,
  uiPackageOf,
  uiPackages,
  vendoredFolders,
  vendoredPathspecs
} from "../src/commands/Laws/internal/uiPackages.ts"
import { inTree, json } from "./support/tree.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** The folders of the UI packages `uiPackages` finds. */
const folders = Effect.map(
  uiPackages(),
  A.map((ui) => ui.folder)
)

describe("ui packages, from what the workspaces declare", () => {
  it("names a slice's web layer, the client, the review kit and the ui-system family, and nothing else", () => {
    const of: {
      (family: string, options: { readonly layer?: string }): (dir: string) => O.Option<string>
      (dir: string, family: string, options: { readonly layer?: string }): O.Option<string>
    } = dual(3, (dir: string, family: string, { layer }: { readonly layer?: string }) =>
      O.map(uiPackageOf({ dir, family: O.some(family), layer: O.fromUndefinedOr(layer) }), (ui) => ui.folder)
    )
    expect(of("packages/stock/web", "context", { layer: "web" })).toEqual(O.some("packages/stock/web/"))
    expect(of("packages/client", "web-kit", {})).toEqual(O.some("packages/client/"))
    expect(of("packages/review", "ui-system", { layer: "review" })).toEqual(O.some("packages/review/"))
    expect(of("packages/foundation/ui-system/form", "ui-system", { layer: "library" })).toEqual(
      O.some("packages/foundation/ui-system/form/")
    )
    // The same layer as the kit's, `library`, but of the foundation's modeling: not UI.
    expect(of("packages/foundation/modeling/csv", "foundation", {})).toEqual(O.none())
    expect(of("packages/stock/host", "context", { layer: "host" })).toEqual(O.none())
    expect(of("packages/stock/domain", "context", { layer: "domain" })).toEqual(O.none())
    expect(of("packages/drivers/d1", "drivers", {})).toEqual(O.none())
    expect(of("packages/kernel", "kernel", {})).toEqual(O.none())
    // An app by its folder: its web source folder alone.
    expect(of("apps/shop", "app", {})).toEqual(O.some("apps/shop/src/web/"))
  })

  it.effect(
    "finds a new slice's web package with no edit, and an app only where it has a src/web",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        {
          "packages/stock/web/package.json": json({ name: "@x/stock-web", beep: { family: "context", layer: "web" } }),
          "packages/warehouse/web/package.json": json({
            name: "@x/warehouse-web",
            beep: { family: "context", layer: "web" }
          }),
          "packages/stock/host/package.json": json({
            name: "@x/stock-host",
            beep: { family: "context", layer: "host" }
          }),
          "packages/foundation/ui-system/kit/package.json": json({
            name: "@x/kit",
            beep: {
              family: "ui-system",
              layer: "library"
            }
          }),
          "packages/foundation/modeling/csv/package.json": json({
            name: "@x/csv",
            beep: {
              family: "foundation",
              kind: "modeling"
            }
          }),
          "apps/shop/package.json": json({ name: "@x/shop" }),
          "apps/shop/src/web/main.tsx": "export {}\n",
          "apps/worker/package.json": json({ name: "@x/worker" }),
          "apps/worker/src/main.ts": "export {}\n"
        },
        folders
      )
      expect(found).toEqual([
        "apps/shop/src/web/",
        "packages/foundation/ui-system/kit/",
        "packages/stock/web/",
        "packages/warehouse/web/"
      ])
    })
  )

  it("reads a file as UI inside a UI package's folder, outside the vendored folders and the app's server", () => {
    const packages = A.getSomes([
      uiPackageOf({ dir: "apps/inventory", family: O.none(), layer: O.none() }),
      uiPackageOf({ dir: "packages/foundation/ui-system/ui", family: O.some("ui-system"), layer: O.some("library") })
    ])
    expect(isUiFile("apps/inventory/src/web/Activity/ActivityPage.screen.tsx", packages)).toBe(true)
    expect(isUiFile("apps/inventory/src/server/index.ts", packages)).toBe(false)
    expect(isUiFile("apps/inventory/src/api/Api.ts", packages)).toBe(false)
    expect(isUiFile("packages/foundation/ui-system/ui/src/PageHeader.component.tsx", packages)).toBe(true)
    expect(isUiFile("packages/foundation/ui-system/ui/src/components/button.tsx", packages)).toBe(false)
    expect(isUiFile("packages/foundation/ui-system/ui/src/hooks/use-mobile.ts", packages)).toBe(false)
    expect(isUiFile("packages/catalog/web/src/Items.screen.tsx", packages)).toBe(false)
  })
})

describe("the kit's vendored folders, said once", () => {
  it("are the registry's components and hooks of the kit, each a folder from the root", () => {
    expect(vendoredFolders).toEqual([
      "packages/foundation/ui-system/ui/src/components/",
      "packages/foundation/ui-system/ui/src/hooks/"
    ])
    expect(vendoredPathspecs).toEqual([
      ":!packages/foundation/ui-system/ui/src/components",
      ":!packages/foundation/ui-system/ui/src/hooks"
    ])
    // A house-written file inside them is exempt by path with the rest.
    // decision: 2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay
    expect(isVendoredUi("packages/foundation/ui-system/ui/src/components/data-table/data-table-state.ts")).toBe(true)
    expect(isVendoredUi("packages/foundation/ui-system/ui/src/PageHeader.component.tsx")).toBe(false)
  })

  it("is the list the laws that leave the vendored kit out read", () => {
    expect(fastRefreshLeftOut).toEqual(vendoredFolders)
    expect(A.filter(throwLeftOut, (path) => A.contains(vendoredFolders, path))).toEqual(vendoredFolders)
    expect(isSourceModule("packages/foundation/ui-system/ui/src/hooks/use-mobile.ts")).toBe(false)
    expect(isSourceModule("packages/foundation/ui-system/ui/src/Theme.tsx")).toBe(true)
  })
})

layer(here)("the repository's UI packages", (it) => {
  it.effect(
    "include every context web workspace and exactly the shared UI and app folders",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const found = yield* folders
      const repo = yield* Repo
      const workspaces = yield* repo.workspaces
      const paths = A.map(workspaces, (workspace) => repo.relative(workspace.dir, repo.root))
      const contextWeb = A.filter(paths, (path) => /^packages\/[^/]+\/web$/.test(path))
      expect(contextWeb).toContain("packages/access/web")
      expect(contextWeb).toContain("packages/catalog/web")
      const expected = A.appendAll(
        A.map(contextWeb, (path) => `${path}/`),
        [
          "apps/inventory/src/web/",
          "packages/client/",
          "packages/foundation/ui-system/data-table/",
          "packages/foundation/ui-system/form/",
          "packages/foundation/ui-system/ui/",
          "packages/review/"
        ]
      )
      expect(found).toEqual(A.sort(expected, Order.String))
    })
  )

  it.effect(
    "hold every folder of screens the fast-refresh ban reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const found = yield* folders
      expect(A.filter(screenFolders, (screens) => !A.some(found, (folder) => Str.startsWith(folder)(screens)))).toEqual(
        []
      )
    })
  )
})
