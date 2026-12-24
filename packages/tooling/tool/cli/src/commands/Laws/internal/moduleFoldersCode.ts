/**
 * Where a file of a package with module folders may sit, read from its path alone (`ModuleFolders.check.ts`): no file
 * is opened. The one thing a reader must not break: a path is judged against the package's own list of modules
 * (`beep.modules` in its `package.json`) and its context, never against a folder this code names, so a module is
 * placed the day its package lists it.
 *
 * **Details**
 *
 * decision: 2026-11-29-a-web-package-has-module-folders-named-for-what-the-person-sees
 * decision: 2026-11-30-only-the-contexts-own-files-sit-at-a-module-packages-root
 * decision: 2026-11-30-every-test-of-a-module-package-sits-in-a-modules-folder
 *
 * Under the package's source root (a package's `src`, the app's web folder) a file sits in one of these places:
 *
 * - `<Module>/<Stem>.<kind>.<ext>`, for a listed module, and a `<Name>.value.ts` in the module's `values` folder: a module is laid out
 *   as a module of the domain is, and nothing sits deeper;
 * - at the root, only the context's own files: a file whose stem is the package's context (`Catalog.runtime.ts`,
 *   `Access.data.ts`), and for the app its entry (`web.main.tsx`, `index.css`). Everything else goes into a module,
 *   so the package keeps no `values` folder at its source root: that folder is a flat package's.
 *
 * A `.value.ts` sits in a `values/` folder and a `values/` folder holds `.value.ts` files only. A file under an
 * `internal/` folder is not read: block-files holds that folder (a package's `internal` folder holds `identity.ts` and nothing else),
 * so no file is refused twice for one reason. A test (`*.test.ts`, `*.test.tsx`, the `.fold`, `.slow` and other test
 * projects included) sits under the test root in the folder named for a listed module, at any depth; any other file
 * of the test root (in `support`, `fixtures`, a helper beside the tests) is no test and is not read. A
 * `*.test.ts` under `support` is one vitest runs, so it is read as a test. The drift test a package's `encoded:write`
 * writes at the test root, `Encoded.types.test.ts`, is not read: that command fixes its place, and git ignores it.
 *
 * Where a misplaced file goes is said as a path when the path alone makes it plain: a `.value.ts` to its `values/`,
 * a file one level too deep to its module's folder, a file whose stem starts with a listed module's name to that
 * module. Otherwise the words say to move it into the folder of the module that shows it (a test: whose screen it
 * drives), which a person decides.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import { encodedTestFile } from "../Encoded.check.ts"
import type { Layer } from "../Kinds.schema.ts"
import type { UiPackage } from "./uiPackages.ts"

/**
 * What is wrong with where a file of a module package sits
 *
 * **Details**
 *
 * What is wrong with where a file sits: at the root without the context's stem, in a folder that is no listed module,
 * below its module's folder, a value outside `values/`, a file in `values/` that is no value, or a test outside
 * its module's folder of the test root.
 *
 * @see {@link ModuleFault.Encoded} for the input alternatives including `"Root"` and `"Stray"`
 * @category models
 */
export const ModuleFault = LiteralKit(["Root", "Stray", "Deep", "LooseValue", "NotAValue", "Test"]).pipe(
  $I.annotate("ModuleFault", { description: "What is wrong with where a file of a module package sits" })
)

export type ModuleFault = typeof ModuleFault.Type

export declare namespace ModuleFault {
  /**
   * The encoded value of `ModuleFault`, written out.
   *
   * @see {@link ModuleFault} for the schema that distinguishes the cases including `"Root"` and `"Stray"`
   * @category models
   */
  export type Encoded = "Root" | "Stray" | "Deep" | "LooseValue" | "NotAValue" | "Test"
}

/**
 * A package with module folders: where its source and tests are, and what it lists
 *
 * **Details**
 *
 * A package with module folders, as the law reads it: its folder, where its source and its tests are, the modules it
 * lists, and which files may sit at its source root.
 *
 * @see {@link ModulePackage.Encoded} for fields such as `dir` and `sourceRoot`
 * @category models
 */
export class ModulePackage extends S.Opaque<ModulePackage, { readonly brand: unique symbol }>()(
  S.Struct({
    dir: S.String.pipe(S.annotateKey({ description: "The workspace's folder, from the root, with its closing slash" })),
    sourceRoot: S.String.pipe(
      S.annotateKey({
        description: "Where its source is, from the root, with its closing slash: src/, an app's src/web/"
      })
    ),
    testRoot: S.String.pipe(
      S.annotateKey({
        description: "Where its tests are, from the root, with its closing slash: test/, an app's test/web/"
      })
    ),
    modules: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The module folders its package.json lists under beep.modules" })
    ),
    rootStems: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The stems a file at the source root may have: the context's name, or none" })
    ),
    entry: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The files that may sit at the source root by name: an app's entry, or none" })
    )
  }).pipe(
    $I.annotate("ModulePackage", {
      description: "A package with module folders: where its source and tests are, and what it lists"
    })
  )
) {}

export declare namespace ModulePackage {
  /**
   * The encoded value of `ModulePackage`, written out.
   *
   * @see {@link ModulePackage} for the schema that checks fields such as `dir` and `sourceRoot`
   * @category models
   */
  export interface Encoded {
    readonly dir: string
    readonly sourceRoot: string
    readonly testRoot: string
    readonly modules: ReadonlyArray<string>
    readonly rootStems: ReadonlyArray<string>
    readonly entry: ReadonlyArray<string>
  }
}

/**
 * A file of a module package that sits in the wrong place
 *
 * **Details**
 *
 * One misplaced file: what is wrong with where it sits, and where it goes, in words that end a sentence.
 *
 * @see {@link Misplaced.Encoded} for the `fault` and `goes` fields
 * @see {@link ModuleFault} for the possible problems with a module's location
 * @category models
 */
export class Misplaced extends S.Opaque<Misplaced, { readonly brand: unique symbol }>()(
  S.Struct({
    fault: ModuleFault.pipe(S.annotateKey({ description: "What is wrong with where it sits" })),
    goes: S.String.pipe(
      S.annotateKey({ description: "Where it goes: a path when its path makes that plain, else the module to choose" })
    )
  }).pipe($I.annotate("Misplaced", { description: "A file of a module package that sits in the wrong place" }))
) {}

export declare namespace Misplaced {
  /**
   * The encoded value of `Misplaced`, written out.
   *
   * @see {@link Misplaced} for the schema that checks the `fault` and `goes` fields
   * @category models
   */
  export interface Encoded {
    readonly fault: ModuleFault.Encoded
    readonly goes: string
  }
}

/**
 * The application entry files allowed at the web source root.
 *
 * @category constants
 */
export const appEntry: ReadonlyArray<string> = ["web.main.tsx", "index.css"]

/** The folder a module's and the package's values sit in. */
const valuesFolder = "values"

/** The folder block-files holds, which this law does not read. */
const internalFolder = "internal"

/** The layers whose package has module folders: a slice's web package, the review region, the app's web folder. */
const moduleLayers: ReadonlyArray<Layer> = ["web", "review", "app"]

/**
 * Whether a UI package has module folders, so it lists them and the law reads it: the one answer the law and
 * `create-package` ask (`uiPackageOf` says which workspace is which UI package).
 *
 * **Example** (Checking whether a review workspace lists module folders)
 *
 * ```ts
 * import { UiPackage } from "./uiPackages.ts"
 * import { hasModuleFolders } from "./moduleFoldersCode.ts"
 *
 * const review = UiPackage.make({ dir: "packages/review/", layer: "review", folder: "packages/review/" })
 * hasModuleFolders(review) // => true
 * ```
 *
 * @category predicates
 */
export const hasModuleFolders = (ui: UiPackage): boolean => A.contains(moduleLayers, ui.layer)

/**
 * A module's folder name, as laws module-folders reads one: Notices
 *
 * **Details**
 *
 * The folder name of a module of a package with module folders (`Notices`), as the law reads a name in `beep.modules`:
 * one name, no slash, dot or space, never `values` or `internal`. The law reads no case rule. `create-package` checks
 * its module with it, so its values are generated in that form.
 *
 * **Example** (A module's folder name, as laws module-folders reads one: Notices)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ModuleName } from "./moduleFoldersCode.ts"
 *
 * S.is(ModuleName)("Notices") // => true
 * S.is(ModuleName)("internal") // => false
 * S.is(ModuleName)("Notices.ts") // => false
 * ```
 *
 * @see {@link ModuleName.Encoded} for the module name supplied as a string
 * @category models
 */
export const ModuleName = S.String.check(
  S.isPattern(/^[^/.\s]+$/, { expected: "one name, with no slash, dot or space" }),
  S.makeFilter((module: string) => module !== valuesFolder && module !== internalFolder, {
    expected: "a name other than values or internal"
  })
).pipe(
  $I.annotate("ModuleName", { description: "A module's folder name, as laws module-folders reads one: Notices" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type ModuleName = typeof ModuleName.Type

export declare namespace ModuleName {
  /**
   * The encoded value of `ModuleName`, written out.
   *
   * @see {@link ModuleName} for the schema that checks the module name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether a name in `beep.modules` is a folder name of its own (`ModuleName`).
 *
 * **Example** (Validating a module folder name)
 *
 * ```ts
 * import { isModuleName } from "./moduleFoldersCode.ts"
 *
 * isModuleName("Notices") // => true
 * ```
 *
 * @category predicates
 */
export const isModuleName = ModuleName.is

/**
 * A context's name as the stem of its own files: `catalog` is `Catalog`, `stock-count` is `StockCount`.
 *
 * **Example** (Turning a context slug into a type name)
 *
 * ```ts
 * import { contextStem } from "./moduleFoldersCode.ts"
 *
 * contextStem("stock-count") // => "StockCount"
 * ```
 *
 * @category converting
 */
export const contextStem = (context: string): string =>
  A.join(
    A.map(Str.split("-")(context), (word) => `${Str.toUpperCase(Str.slice(0, 1)(word))}${Str.slice(1)(word)}`),
    ""
  )

/**
 * Whether a file is a test: its name ends `.test.ts` or `.test.tsx`, a test project's (`.fold.test.ts`) included.
 *
 * **Example** (Identifying a test inside a module folder)
 *
 * ```ts
 * import { isModuleTest } from "./moduleFoldersCode.ts"
 *
 * isModuleTest("packages/catalog/web/test/Notices/StoredNotices.test.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isModuleTest = (file: string): boolean => /\.test\.tsx?$/.test(file)

/** A file's name: its last segment. */
const nameOf = (file: string): string => O.getOrElse(A.last(Str.split("/")(file)), () => file)

/** A file name's stem: what comes before its first dot. */
const stemOf = (name: string): string => O.getOrElse(A.head(Str.split(".")(name)), () => name)

const isValue = (name: string): boolean => Str.endsWith(".value.ts")(name)

/** The listed module a stem starts with, the longest first, if one does. */
const moduleByStem: {
  (stem: string): (modules: ReadonlyArray<string>) => O.Option<string>
  (modules: ReadonlyArray<string>, stem: string): O.Option<string>
} = dual(2, (modules: ReadonlyArray<string>, stem: string): O.Option<string> =>
  A.findFirst(
    A.sort(
      modules,
      Order.mapInput(Order.flip(Order.Number), (module: string) => module.length)
    ),
    (module) => Str.isNonEmpty(module) && Str.startsWith(module)(stem)
  )
)

/** The segments of a file below a folder, or none when it is not under that folder. */
const below: {
  (folder: string): (file: string) => O.Option<ReadonlyArray<string>>
  (file: string, folder: string): O.Option<ReadonlyArray<string>>
} = dual(2, (file: string, folder: string): O.Option<ReadonlyArray<string>> =>
  Str.startsWith(folder)(file) && file.length > folder.length
    ? O.some(Str.split("/")(Str.slice(folder.length)(file)))
    : O.none()
)

/**
 * Whether the law reads a file as source of a package: under its source root and in no `internal/` folder.
 *
 * @category predicates
 */
export const readsSource: {
  /**
   * Data-last. Check a file against the package layout.
   *
   * **Example** (Skipping a private implementation file)
   *
   * ```ts
   * import { ModulePackage, readsSource } from "./moduleFoldersCode.ts"
   *
   * const pkg = ModulePackage.make({
   *   dir: "", sourceRoot: "src/", testRoot: "test/",
   *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
   * })
   * readsSource(pkg)("src/internal/cache.ts") // => false
   * ```
   */
  (pkg: ModulePackage): (file: string) => boolean
  /**
   * Data-first. Check a file against the package layout.
   *
   * **Example** (Reading a file under a listed module)
   *
   * ```ts
   * import { ModulePackage, readsSource } from "./moduleFoldersCode.ts"
   *
   * const pkg = ModulePackage.make({
   *   dir: "", sourceRoot: "src/", testRoot: "test/",
   *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
   * })
   * readsSource("src/Notices/Notice.data.ts", pkg) // => true
   * ```
   */
  (file: string, pkg: ModulePackage): boolean
} = dual(2, (file: string, pkg: ModulePackage): boolean =>
  O.exists(below(file, pkg.sourceRoot), (segments) => !A.contains(A.dropRight(segments, 1), internalFolder))
)

/**
 * Whether the law reads a file as a test of a package: a test under its test root.
 *
 * @category predicates
 */
export const readsTest: {
  /**
   * Data-last. Check a file against the package layout.
   *
   * **Example** (Skipping a support file with no tests)
   *
   * ```ts
   * import { ModulePackage, readsTest } from "./moduleFoldersCode.ts"
   *
   * const pkg = ModulePackage.make({
   *   dir: "", sourceRoot: "src/", testRoot: "test/",
   *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
   * })
   * readsTest(pkg)("test/support/files.ts") // => false
   * ```
   */
  (pkg: ModulePackage): (file: string) => boolean
  /**
   * Data-first. Check a file against the package layout.
   *
   * **Example** (Reading a test in a module folder)
   *
   * ```ts
   * import { ModulePackage, readsTest } from "./moduleFoldersCode.ts"
   *
   * const pkg = ModulePackage.make({
   *   dir: "", sourceRoot: "src/", testRoot: "test/",
   *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
   * })
   * readsTest("test/Notices/Notice.test.ts", pkg) // => true
   * ```
   */
  (file: string, pkg: ModulePackage): boolean
} = dual(
  2,
  (file: string, pkg: ModulePackage): boolean =>
    isModuleTest(file) && O.isSome(below(file, pkg.testRoot)) && file !== `${pkg.dir}${encodedTestFile}`
)

/** Where a source file goes when its path does not say: the words for a person to choose a module. */
const chooseModule = "into the folder of the module that shows it"

/** Where a value goes when its path does not say. */
const chooseValuesModule = "into the values/ of the module that reads it"

/** Where a test goes when its path does not say: a module's folder under the package's own test root. */
const chooseTestModule = (pkg: ModulePackage): string =>
  `into ${pkg.testRoot}<Module>/ of the module whose screen it drives`

/** A source file's place by its stem: a listed module its stem starts with, else the words to choose one. */
const byStem =
  (pkg: ModulePackage) =>
  (name: string): string =>
    O.match(moduleByStem(pkg.modules, stemOf(name)), {
      onNone: () => (isValue(name) ? chooseValuesModule : chooseModule),
      onSome: (module) =>
        isValue(name)
          ? `to ${pkg.sourceRoot}${module}/${valuesFolder}/${name}`
          : `to ${pkg.sourceRoot}${module}/${name}`
    })

/** A misplaced file of a fault, given where it goes. */
const misplaced =
  (fault: ModuleFault) =>
  (goes: string): O.Option<Misplaced> =>
    O.some(Misplaced.make({ fault, goes }))

/** One source file of a package: the folders below its source root, and its name. */
type SourceAt = { readonly segments: ReadonlyArray<string>; readonly name: string; readonly pkg: ModulePackage }

/** Where a source directly in the source root sits wrong, if it does: none for an entry or a root stem. */
const rootSourcePlace = ({ name, pkg }: Omit<SourceAt, "segments">): O.Option<Misplaced> =>
  A.contains(pkg.entry, name) || A.contains(pkg.rootStems, stemOf(name))
    ? O.none()
    : misplaced(ModuleFault.Enum.Root)(byStem(pkg)(name))

/** The fault of a misplaced source in a listed module: loose in its folder, not a value in `values/`, or deeper. */
const moduleFaultOf = ({ loose, inValues }: { readonly loose: boolean; readonly inValues: boolean }): ModuleFault =>
  loose ? ModuleFault.Enum.LooseValue : inValues ? ModuleFault.Enum.NotAValue : ModuleFault.Enum.Deep

/** Where a source in a listed module goes: a value to the module's `values/`, anything else to the module's folder. */
const moduleTargetOf = ({ segments, name, pkg }: SourceAt): string => {
  const module = `${pkg.sourceRoot}${O.getOrElse(A.head(segments), () => "")}/`
  return isValue(name) ? `to ${module}${valuesFolder}/${name}` : `to ${module}${name}`
}

/**
 * Where a source in a listed module's folder sits wrong, if it does: a value belongs in the module's `values/`, and
 * anything else directly in the module's folder.
 */
const moduleSourcePlace = (at: SourceAt): O.Option<Misplaced> => {
  const loose = A.length(at.segments) === 2
  const inValues = A.length(at.segments) === 3 && O.exists(A.get(at.segments, 1), (second) => second === valuesFolder)
  const fits = loose ? !isValue(at.name) : inValues && isValue(at.name)
  return fits ? O.none() : misplaced(moduleFaultOf({ loose, inValues }))(moduleTargetOf(at))
}

/**
 * Where a file sits wrong in its package, if it does: none for a file in its place.
 *
 * @category models
 */
export interface Placement {
  /** Data-last: the package first, for every file of it. */
  (pkg: ModulePackage): (file: string) => O.Option<Misplaced>
  /** Data-first: the file and its package. */
  (file: string, pkg: ModulePackage): O.Option<Misplaced>
}

/** A placement that judges a file by its folders below the package's `root` and its name. */
const placement = ({
  root,
  judge
}: {
  readonly root: "sourceRoot" | "testRoot"
  readonly judge: (where: {
    readonly segments: ReadonlyArray<string>
    readonly name: string
    readonly pkg: ModulePackage
  }) => O.Option<Misplaced>
}): Placement =>
  dual(2, (file: string, pkg: ModulePackage): O.Option<Misplaced> =>
    judge({ segments: O.getOrElse(below(file, pkg[root]), A.empty<string>), name: nameOf(file), pkg })
  )

/**
 * Where a source file sits wrong in its package, if it does: none for a file in its place. The file is one
 * `readsSource` reads.
 *
 * **Example** (Allowing a context file at the source root)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ModulePackage, placeSource } from "./moduleFoldersCode.ts"
 *
 * const pkg = ModulePackage.make({
 *   dir: "", sourceRoot: "src/", testRoot: "test/",
 *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
 * })
 * O.isNone(placeSource(pkg)("src/Catalog.data.ts")) // => true
 * ```
 *
 * **Example** (Reporting an unrelated source at the root)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ModulePackage, placeSource } from "./moduleFoldersCode.ts"
 *
 * const pkg = ModulePackage.make({
 *   dir: "", sourceRoot: "src/", testRoot: "test/",
 *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
 * })
 * O.getOrThrow(placeSource("src/LazyScreen.atoms.ts", pkg)).fault // => "Root"
 * ```
 *
 * @category getters
 */
export const placeSource: Placement = placement({
  root: "sourceRoot",
  judge: ({ segments, name, pkg }): O.Option<Misplaced> =>
    A.length(segments) === 1
      ? rootSourcePlace({ name, pkg })
      : O.exists(A.head(segments), (first) => A.contains(pkg.modules, first))
        ? moduleSourcePlace({ segments, name, pkg })
        : misplaced(ModuleFault.Enum.Stray)(byStem(pkg)(name))
})

/**
 * Where a test sits wrong in its package, if it does: none for a test in the test root's folder of a listed module. The
 * file is one `readsTest` reads.
 *
 * **Example** (Accepting a test under its module)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ModulePackage, placeTest } from "./moduleFoldersCode.ts"
 *
 * const pkg = ModulePackage.make({
 *   dir: "", sourceRoot: "src/", testRoot: "test/",
 *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
 * })
 * O.isNone(placeTest(pkg)("test/Notices/Notice.test.ts")) // => true
 * ```
 *
 * **Example** (Reporting a test outside its module)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ModulePackage, placeTest } from "./moduleFoldersCode.ts"
 *
 * const pkg = ModulePackage.make({
 *   dir: "", sourceRoot: "src/", testRoot: "test/",
 *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
 * })
 * O.getOrThrow(placeTest("test/LazyScreen.test.ts", pkg)).fault // => "Test"
 * ```
 *
 * @category getters
 */
export const placeTest: Placement = placement({
  root: "testRoot",
  judge: ({ segments, name, pkg }): O.Option<Misplaced> =>
    A.length(segments) > 1 && O.exists(A.head(segments), (first) => A.contains(pkg.modules, first))
      ? O.none()
      : moduleByStem(pkg.modules, stemOf(name)).pipe(
          O.match({
            onNone: () => chooseTestModule(pkg),
            onSome: (module) => `to ${pkg.testRoot}${module}/${name}`
          }),
          misplaced(ModuleFault.Enum.Test)
        )
})

/**
 * What is wrong with a package's list of modules, in words, given the source files the law reads in it: a name that
 * is no folder name of its own (empty, with a slash or a dot, `values` or `internal`), a name listed twice, and a
 * listed module whose folder holds no source file.
 *
 * @category getters
 */
export const listFaults: {
  /**
   * Data-last. Check a package against its source files.
   *
   * **Example** (Matching a listed module to its source folder)
   *
   * ```ts
   * import { ModulePackage, listFaults } from "./moduleFoldersCode.ts"
   *
   * const pkg = ModulePackage.make({
   *   dir: "", sourceRoot: "src/", testRoot: "test/",
   *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
   * })
   * listFaults(["src/Notices/Notice.data.ts"])(pkg) // => []
   * ```
   */
  (sources: ReadonlyArray<string>): (pkg: ModulePackage) => ReadonlyArray<string>
  /**
   * Data-first. Check a package against its source files.
   *
   * **Example** (Reporting a listed module with no source)
   *
   * ```ts
   * import { ModulePackage, listFaults } from "./moduleFoldersCode.ts"
   *
   * const pkg = ModulePackage.make({
   *   dir: "", sourceRoot: "src/", testRoot: "test/",
   *   modules: ["Notices"], rootStems: ["Catalog"], entry: []
   * })
   * listFaults(pkg, ["src/Catalog.data.ts"]) // => ['lists the module "Notices", but src/Notices/ holds no file: take it off the list, or move the module\'s files there']
   * ```
   */
  (pkg: ModulePackage, sources: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, (pkg: ModulePackage, sources: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.flatMap(A.dedupe(pkg.modules), (module) => {
    if (!isModuleName(module)) {
      return [
        `lists "${module}" as a module, which is no folder name of its own (one name, no slash or dot, never values or internal): write the module's folder name`
      ]
    }
    const twice = A.length(A.filter(pkg.modules, (listed) => listed === module)) > 1
    const empty = !A.some(sources, (file) => Str.startsWith(`${pkg.sourceRoot}${module}/`)(file))
    return A.appendAll(
      twice ? [`lists the module "${module}" twice: write it once`] : [],
      empty
        ? [
            `lists the module "${module}", but ${pkg.sourceRoot}${module}/ holds no file: take it off the list, or move the module's files there`
          ]
        : []
    )
  })
)
