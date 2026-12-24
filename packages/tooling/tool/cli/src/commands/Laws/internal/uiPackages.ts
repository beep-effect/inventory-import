/**
 * The one answer to "which files are UI" and "which are vendored", for every law that reads the UI grammar. The
 * one thing a reader must not break: a law asks here, and never writes a folder of its own, so a new slice's web
 * package is UI the day its `package.json` says so, and the vendored folders are named once.
 *
 * **Details**
 *
 * - UI: a workspace whose layer (`layerOf`, from its folder and the `beep` block of its `package.json`) is a slice's
 *   `web`, the `client` or the `review` kit, or whose family is `ui-system` (the kit and the form package: their
 *   layer, `library`, is also modeling's, so the family tells them apart); and an app's `web` source folder, never its
 *   `server`, `api` or `build` folder, where the app has one. A package's whole folder is UI, its tests included; a law
 *   that reads only the source folder or leaves tests out says so itself. An app's UI is its `web` source folder
 *   alone, so its web tests are not UI files here, while a UI package's test folder is.
 * - Vendored: the `components` and `hooks` folders of the kit's source, the wrappers of ui-sdk's parts and the pieces first taken
 *   from the shadcn registry. The six house-written files inside them stay there and are exempt by path with the rest,
 *   so the list is the two folders whole.
 *
 * decision: 2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../../Cli.errors.ts"
import { scratchpadFolder } from "../../../Repo.schema.ts"
import { Repo } from "../../../Repo.service.ts"
import { CodeFile, FolderPath, TestFile } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { Layer, declaredPlace, layerOf } from "../Kinds.schema.ts"

/**
 * The kit's folder, from the root.
 *
 * @category constants
 */
export const kitFolder = "packages/foundation/ui-system/ui"

/**
 * The form package's folder, from the root.
 *
 * @category constants
 */
export const formFolder = "packages/foundation/ui-system/form"

/**
 * The kinds one UI package opens to other packages
 *
 * **Details**
 *
 * The kinds one UI package opens to other packages, as its own row: the kinds another package reads of it. Its
 * layer's row in the registry (`exportedBy`) is the most it may open; this row is what it does.
 *
 * decision: 2026-11-30-each-ui-package-opens-the-kinds-others-read-of-it
 *
 * @see {@link PackageOpens.Encoded} for the `dir` and `kinds` fields
 * @category models
 */
export class PackageOpens extends S.Opaque<PackageOpens, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root, with no closing slash" })),
    kinds: S.Array(S.String).pipe(S.annotateKey({ description: "The kinds it opens, by name" }))
  }).pipe($I.annotate("PackageOpens", { description: "The kinds one UI package opens to other packages" }))
) {}

export declare namespace PackageOpens {
  /**
   * The encoded value of `PackageOpens`, written out.
   *
   * @see {@link PackageOpens} for the schema that checks the `dir` and `kinds` fields
   * @category models
   */
  export interface Encoded {
    readonly dir: string
    readonly kinds: ReadonlyArray<string>
  }
}

/**
 * The rows of the two libraries: the kit opens component, atoms, rules, browser and data; the form package opens
 * rules, value, runtime, atoms and browser. Both are of layer `library`, whose row in the registry is the union of the
 * two, so a key of a kind only the other opens (the form package's `./*.component`, the kit's `./*.value`) is refused
 * by this row, not by the layer's. A package with no row here opens what its layer's row says.
 *
 * @category constants
 */
export const libraryOpens: ReadonlyArray<PackageOpens> = [
  PackageOpens.make({ dir: kitFolder, kinds: ["component", "atoms", "rules", "browser", "data"] }),
  PackageOpens.make({ dir: formFolder, kinds: ["rules", "value", "runtime", "atoms", "browser"] })
]

/**
 * The kit's vendored folders, from the kit's folder: the registry's components and hooks.
 *
 * @category constants
 */
export const kitVendored: ReadonlyArray<string> = ["src/components", "src/hooks"]

/**
 * The kit's vendored folders, from the root, each with its closing slash: what every law that leaves them out reads.
 *
 * **Example** (Recognizing the two vendored UI folders)
 *
 * ```ts
 * import { vendoredFolders } from "./uiPackages.ts"
 *
 * vendoredFolders // => ["packages/foundation/ui-system/ui/src/components/", "packages/foundation/ui-system/ui/src/hooks/"]
 * ```
 *
 * @category constants
 */
export const vendoredFolders: ReadonlyArray<string> = A.map(kitVendored, (folder) => `${kitFolder}/${folder}/`)

/**
 * The vendored folders as git pathspecs that leave them out of a listing.
 *
 * **Example** (Excluding the registry components and hooks from Git listings)
 *
 * ```ts
 * import { vendoredPathspecs } from "./uiPackages.ts"
 *
 * vendoredPathspecs // => [":!packages/foundation/ui-system/ui/src/components", ":!packages/foundation/ui-system/ui/src/hooks"]
 * ```
 *
 * @category constants
 */
export const vendoredPathspecs: ReadonlyArray<string> = A.map(kitVendored, (folder) => `:!${kitFolder}/${folder}`)

/**
 * Whether a file, from the root, is in the kit's vendored folders.
 *
 * **Example** (Whether a file, from the root, is in the kit's vendored folders)
 *
 * ```ts
 * import { isVendoredUi } from "./uiPackages.ts"
 *
 * isVendoredUi("packages/foundation/ui-system/ui/src/components/button.tsx") // => true
 * ```
 *
 * @category predicates
 */
export const isVendoredUi = (file: string): boolean => A.some(vendoredFolders, (folder) => Str.startsWith(folder)(file))

const scratchExperiments = `${scratchpadFolder}/experiments/`

const scratchArtifacts: ReadonlyArray<string> = [".state", "node_modules", "dist", "dist-ssr"]

/**
 * Whether a file is experiment source that can be inspected by UI laws.
 *
 * **Details**
 *
 * The laws still select the relevant constructs or file kinds. Scratchpad experiments have no UI package or layer.
 *
 * **Example** (Selecting an experiment component)
 *
 * ```ts
 * import { isScratchSource } from "./uiPackages.ts"
 *
 * isScratchSource("scratchpad/experiments/probe/Probe.component.tsx") // => true
 * isScratchSource("scratchpad/experiments/probe/test/Probe.component.tsx") // => false
 * ```
 *
 * @category predicates
 */
export const isScratchSource = (file: string): boolean =>
  Str.startsWith(scratchExperiments)(file) &&
  /^[^/]+\/.+/.test(Str.slice(scratchExperiments.length)(file)) &&
  CodeFile.is(file) &&
  !TestFile.is(file) &&
  !/\.d\.[cm]?ts$/.test(file) &&
  !A.some(Str.split(file, "/"), (part) => A.contains(scratchArtifacts, part))

/**
 * The folders of screen code the fast-refresh ban reads, from the root: the app's `web` source folder and four packages,
 * each under its source folder. It is that law's own list, written out, not derived from `uiPackages`: the build's
 * `screenPackages` (in the inventory app's vite config) names five packages, the form package (`@inventory/form`,
 * which holds `Form.component.tsx`) among them, and this list does not read
 * it, nor the client. Whether it should is a change to what the law finds, left for its own pull request.
 *
 * @category constants
 */
export const screenFolders: ReadonlyArray<string> = [
  "apps/inventory/src/web/",
  "packages/foundation/ui-system/ui/src/",
  "packages/review/src/",
  "packages/access/web/src/",
  "packages/catalog/web/src/"
]

/**
 * What the fast-refresh ban does not read inside `screenFolders`: the vendored folders, whose exports their registry sets.
 *
 * @category constants
 */
export const fastRefreshLeftOut: ReadonlyArray<string> = vendoredFolders

/** The layers whose package is UI whatever its family. */
const uiLayers: ReadonlyArray<Layer> = ["web", "client", "review"]

/** The family whose packages are UI whatever their layer. */
const uiFamily = "ui-system"

/** Where an app keeps its screens, from the app's folder. */
const appWeb = "src/web/"

/**
 * A workspace whose files are UI, and where they are
 *
 * **Details**
 *
 * A UI package: the workspace, its layer, and the folder its UI files are in.
 *
 * @see {@link UiPackage.Encoded} for fields such as `dir` and `layer`
 * @category models
 */
export class UiPackage extends S.Opaque<UiPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.String.pipe(S.annotateKey({ description: "The workspace's folder, from the root, with its closing slash" })),
    layer: Layer.pipe(S.annotateKey({ description: "Its layer, as the registry of kinds gives it" })),
    folder: S.String.pipe(
      S.annotateKey({
        description:
          "Where its UI files are, from the root, with its closing slash: a package's folder, an app's src/web/"
      })
    )
  }).pipe($I.annotate("UiPackage", { description: "A workspace whose files are UI, and where they are" }))
) {}

export declare namespace UiPackage {
  /**
   * The encoded value of `UiPackage`, written out.
   *
   * @see {@link UiPackage} for the schema that checks fields such as `dir` and `layer`
   * @category models
   */
  export interface Encoded {
    readonly dir: string
    readonly layer: Layer.Encoded
    readonly folder: string
  }
}

/**
 * The UI package a workspace is, if it is one, from its folder (from the root) and its `beep` block. An app is given
 * its `web` source folder whether or not it has one; `uiPackages` keeps it only where it does.
 *
 * **Example** (Finding the source folder of a web workspace)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { uiPackageOf } from "./uiPackages.ts"
 *
 * const ui = uiPackageOf({ dir: "packages/catalog/web", layer: O.some("web"), family: O.some("context") })
 * O.map(ui, (entry) => entry.folder) // => O.some("packages/catalog/web/")
 * ```
 *
 * @category constructors
 */
export const uiPackageOf = (workspace: {
  readonly dir: string
  readonly family: O.Option<string>
  readonly layer: O.Option<string>
}): O.Option<UiPackage> =>
  O.flatMap(FolderPath.decodeOption(workspace.dir), (dir) =>
    O.flatMap(layerOf(workspace), (layer) =>
      layer === "app"
        ? O.some(UiPackage.make({ dir, layer, folder: `${dir}${appWeb}` }))
        : A.contains(uiLayers, layer) || O.contains(workspace.family, uiFamily)
          ? O.some(UiPackage.make({ dir, layer, folder: dir }))
          : O.none()
    )
  )

/**
 * Where a UI package's source is, from the root: an app's `web` source folder (its UI folder already), a package's source folder.
 *
 * **Example** (Resolving a review package’s source root)
 *
 * ```ts
 * import { UiPackage } from "./uiPackages.ts"
 * import { sourceRootOf } from "./uiPackages.ts"
 *
 * sourceRootOf(UiPackage.make({ dir: "packages/review/", layer: "review", folder: "packages/review/" })) // => "packages/review/src/"
 * ```
 *
 * @category getters
 */
export const sourceRootOf = (ui: UiPackage): string => (Layer.is.app(ui.layer) ? ui.folder : `${ui.dir}src/`)

const byFolder: Order.Order<UiPackage> = Order.mapInput(Order.String, (ui: UiPackage) => ui.folder)

/**
 * Every UI package of the repository, in the order of their folders, read from what the workspaces declare. An app
 * with no `web` source folder holds no UI and is left out.
 *
 * @category programs
 */
export const uiPackages = Effect.fn("uiPackages.uiPackages")(function* (): Effect.fn.Return<
  ReadonlyArray<UiPackage>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const found = A.filterMap(
    workspaces,
    Filter.fromPredicateOption((workspace) =>
      uiPackageOf(declaredPlace({ dir: repo.relative(workspace.dir, repo.root), beep: workspace.manifest.beep }))
    )
  )
  const kept = yield* Effect.filter(
    found,
    (ui) => (ui.layer === "app" ? repo.exists(repo.join(repo.root, ui.folder)) : Effect.succeed(true)),
    { concurrency: 1 }
  )
  return A.sort(kept, byFolder)
})

/**
 * Whether a file, from the root, is UI: inside a UI package's folder and outside the vendored folders.
 *
 * @category predicates
 */
export const isUiFile: {
  /**
   * Data-last. Including a registered web package and excluding another package.
   *
   * **Example** (Including a registered web package and excluding another package)
   *
   * ```ts
   * import { isUiFile, UiPackage } from "./uiPackages.ts"
   *
   * const ui = UiPackage.make({ dir: "packages/catalog/web/", folder: "packages/catalog/web/", layer: "web" })
   * isUiFile([ui])("packages/catalog/web/src/Notices/Notices.rules.ts") // => true
   * isUiFile([ui])("packages/catalog/domain/src/Models.ts") // => false
   * ```
   */
  (packages: ReadonlyArray<UiPackage>): (file: string) => boolean
  /**
   * Data-first. Including a registered web package and excluding another package.
   *
   * **Example** (Including a registered web package and excluding another package)
   *
   * ```ts
   * import { isUiFile, UiPackage } from "./uiPackages.ts"
   *
   * const ui = UiPackage.make({ dir: "packages/catalog/web/", folder: "packages/catalog/web/", layer: "web" })
   * isUiFile("packages/catalog/web/src/Notices/Notices.rules.ts", [ui]) // => true
   * isUiFile("packages/catalog/domain/src/Models.ts", [ui]) // => false
   * ```
   */
  (file: string, packages: ReadonlyArray<UiPackage>): boolean
} = dual(
  2,
  (file: string, packages: ReadonlyArray<UiPackage>): boolean =>
    A.some(packages, (ui) => Str.startsWith(ui.folder)(file)) && !isVendoredUi(file)
)
