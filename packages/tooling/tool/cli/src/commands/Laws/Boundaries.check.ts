/**
 * Checks workspace imports against package manifests, dependency direction and the permitted public entry points.
 * Hoisted dependencies can resolve even when a package has no right to use them. This check uses the importing
 * package’s declarations and its assigned family, context and layer.
 *
 * **Details**
 *
 * Production source may use dependencies and peer dependencies. Tests may also use development dependencies.
 * A cross-workspace import must use the package’s exports. Files outside every workspace retain relative paths.
 * Root tool dependencies do not give production packages permission to import those tools.
 *
 * The checker reads static imports, re-exports, require expressions and dynamic imports with literal targets.
 * It also checks manifests, build configuration, globs and stylesheet directives for references into the scratchpad.
 * It cannot resolve paths assembled at runtime.
 *
 * A package’s allowed dependencies and the kinds of files it may load are separate checks. For example, a screen
 * can use its context’s domain but cannot load a port or handler. The file-kind check exempts type-only imports
 * and tests. Cross-host imports, including types and tests, are limited to tables for typed foreign keys.
 * Table files can re-export other tables only.
 *
 * Drizzle and its adapters are restricted to drivers, hosts and designated server-side application code.
 * An app can import a host only on its server side. Browser code can use the documented browser entries of a driver.
 * These checks inspect the imports each file declares.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { ContextLayer, FamilyName, UiSystemLayer, scratchpadFolder } from "../../Repo.schema.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { ModuleSpecifierParts, packageNameOf, readModuleSpecifier, relativePathOf } from "../../Specifier.schema.ts"
import { objectOf, stringsIn } from "../../Sync.rules.ts"
import { $I } from "../../internal/identity.ts"
import { isWrittenExample } from "../Docs/Examples.rules.ts"
import { Importer, Layer, endingOf, kinds, renamed } from "./Kinds.schema.ts"
import type { WrittenImport } from "./internal/importsCode.ts"
import { readImports, readWrittenImports } from "./internal/importsCode.ts"
import { targetsOf } from "./internal/internalsCode.ts"
import { PatternReading, readPatternKey } from "./internal/patternKeysCode.ts"
import type { Node } from "./internal/tryCode.ts"
import { child, children, isNode, nodes, stringValueOf } from "./internal/tryCode.ts"

/** A TypeScript module the boundaries law reads in a package's `src/` and `test/`: `.ts`, `.mts` or `.tsx`. */
const ModuleFile = S.String.check(S.isPattern(/\.(m?ts|tsx)$/, { expected: "a .ts, .mts or .tsx file" })).pipe(
  $I.annotate("ModuleFile", { description: "A TypeScript module the boundaries law reads in src/ and test/" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A code file at the repository's root: JavaScript or TypeScript, of any module kind. */
const RootCodeFile = S.String.check(
  S.isPattern(/\.(c?m?[jt]s|tsx)$/, { expected: "a JavaScript or TypeScript file" })
).pipe(
  $I.annotate("RootCodeFile", { description: "A code file at the repository's root, of any module kind" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A code file of a package read beside its `src/` and `test/` modules: JavaScript or TypeScript, of any module kind. */
const BesideCodeFile = S.String.check(
  S.isPattern(/\.(c?m?[jt]sx?)$/, { expected: "a JavaScript or TypeScript file" })
).pipe(
  $I.annotate("BesideCodeFile", { description: "A code file of a package outside what is read as src/ and test/" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * Every workspace within its row, or each import against it
 *
 * **Details**
 *
 * What `laws boundaries` finds: every workspace within its row, or a refusal and each import or declaration against
 * it.
 *
 * @see {@link BoundariesFinding.Encoded} for the cases tagged `IntoTests` and `TestGlobal` among others
 * @category models
 */
export const BoundariesFinding = S.TaggedUnion({
  Held: { workspaces: S.Int.pipe(S.annotateKey({ description: "How many workspaces were read" })) },
  Refused: {},
  DeclaredAgainstRow: {
    name: S.String.pipe(S.annotateKey({ description: "The workspace that declares it" })),
    dependency: S.String.pipe(S.annotateKey({ description: "The workspace package its row refuses" }))
  },
  IntoApps: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The relative path that reaches into apps/" }))
  },
  OutOfPackage: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The relative path that reaches into another package" }))
  },
  Undeclared: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    imported: S.String.pipe(S.annotateKey({ description: "The workspace package it imports" })),
    name: S.String.pipe(S.annotateKey({ description: "The workspace that does not declare it" }))
  },
  UndeclaredThirdParty: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    imported: S.String.pipe(S.annotateKey({ description: "The third-party package it imports" })),
    name: S.String.pipe(S.annotateKey({ description: "The workspace that does not declare it" }))
  },
  TestOnly: {
    where: S.String.pipe(S.annotateKey({ description: "The file under src, from the root" })),
    imported: S.String.pipe(S.annotateKey({ description: "The package it imports" })),
    name: S.String.pipe(S.annotateKey({ description: "The workspace that declares it only in devDependencies" }))
  },
  ImportedAgainstRow: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    imported: S.String.pipe(S.annotateKey({ description: "The workspace package its row refuses" }))
  },
  ClosedKind: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The entry of a context's package it imports" })),
    ending: S.String.pipe(S.annotateKey({ description: "The ending of the file that entry names: its kind" })),
    from: Importer.pipe(S.annotateKey({ description: "Who imports it: a layer of a context, or the app" })),
    importedBy: S.Array(Importer).pipe(S.annotateKey({ description: "Who the registry lets import the kind" }))
  },
  ForeignHostFile: {
    where: S.String.pipe(S.annotateKey({ description: "The host's file, from the root" })),
    specifier: S.String.pipe(
      S.annotateKey({ description: "The entry of another context's host it imports, which names no .table.ts file" })
    )
  },
  DrizzleOutside: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    imported: S.String.pipe(S.annotateKey({ description: "The package of Drizzle it imports" }))
  },
  DeclaresDrizzle: {
    name: S.String.pipe(S.annotateKey({ description: "The workspace that declares it" })),
    dependency: S.String.pipe(S.annotateKey({ description: "The package of Drizzle it declares" }))
  },
  TableOutside: {
    where: S.String.pipe(S.annotateKey({ description: "The app's file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The entry of a host it imports" })),
    ending: S.String.pipe(S.annotateKey({ description: "The ending of the file that entry names: table or relations" }))
  },
  TableReexport: {
    where: S.String.pipe(S.annotateKey({ description: "The .table.ts file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "What it re-exports, which is not a .table.ts" }))
  },
  DriverServerHalf: {
    where: S.String.pipe(S.annotateKey({ description: "The web package's file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The entry of a Drizzle driver it imports" }))
  },
  HostOutside: {
    where: S.String.pipe(S.annotateKey({ description: "The app's file outside its server side, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The entry of a host it imports" }))
  },
  BrowserServerHalf: {
    where: S.String.pipe(S.annotateKey({ description: "The app's file outside its server side, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "The entry of a Drizzle driver it imports" }))
  },
  OneFileKey: {
    where: S.String.pipe(S.annotateKey({ description: "The package.json of a domain or a contract, from the root" })),
    key: S.String.pipe(S.annotateKey({ description: "The export key that names one file" })),
    layer: Layer.pipe(S.annotateKey({ description: "The package's layer" }))
  },
  NotAKindPattern: {
    where: S.String.pipe(S.annotateKey({ description: "The package.json of a domain or a contract, from the root" })),
    key: S.String.pipe(S.annotateKey({ description: "The pattern key that is not one of a kind its layer opens" })),
    layer: Layer.pipe(S.annotateKey({ description: "The package's layer" }))
  },
  DeclaresScratchpad: {
    name: S.String.pipe(S.annotateKey({ description: "The workspace that declares the scratchpad" })),
    dependency: S.String.pipe(S.annotateKey({ description: "The scratchpad's package name" }))
  },
  IntoScratchpad: {
    where: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "What it imports: the scratchpad's name or a path into it" }))
  },
  IntoTests: {
    where: S.String.pipe(S.annotateKey({ description: "The file under src, from the root" })),
    specifier: S.String.pipe(
      S.annotateKey({ description: "The import or reference path that reaches its package's test folder" })
    )
  },
  TestGlobal: {
    where: S.String.pipe(S.annotateKey({ description: "The file under test that declares a global, from the root" }))
  },
  TestAugments: {
    where: S.String.pipe(S.annotateKey({ description: "The file under test, from the root" })),
    module: S.String.pipe(S.annotateKey({ description: "The module it declares or augments by name" }))
  },
  TestPatternOnly: {
    where: S.String.pipe(S.annotateKey({ description: "The file under src, from the root" })),
    specifier: S.String.pipe(S.annotateKey({ description: "What it imports" })),
    pattern: S.String.pipe(S.annotateKey({ description: "The declare module pattern that alone types it" })),
    declaredIn: S.String.pipe(S.annotateKey({ description: "The file under test that declares it, from the root" }))
  },
  UnknownFamily: {
    name: S.String.pipe(S.annotateKey({ description: "The workspace whose beep.family the law does not know" })),
    word: S.Option(S.String).pipe(S.annotateKey({ description: "The family it names, or none when it names none" })),
    accepted: S.Array(S.String).pipe(S.annotateKey({ description: "The families the law knows" }))
  },
  UnknownLayer: {
    name: S.String.pipe(S.annotateKey({ description: "The workspace whose beep.layer its family does not take" })),
    family: S.String.pipe(S.annotateKey({ description: "Its family" })),
    word: S.Option(S.String).pipe(S.annotateKey({ description: "The layer it names, or none when it names none" })),
    accepted: S.Array(S.String).pipe(S.annotateKey({ description: "The layers its family takes, none for most" }))
  }
}).pipe(
  $I.annotate("BoundariesFinding", { description: "Every workspace within its row, or each import against it" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    boundariesSentence: schema.match({
      Held: ({ workspaces }) => out(`check-boundaries OK  ${workspaces} workspaces`),
      Refused: () => err("check-boundaries FAIL"),
      DeclaredAgainstRow: ({ name, dependency }) =>
        err(`  ${name} declares ${dependency}, which its layer may not use`),
      IntoApps: ({ where, specifier }) => err(`  ${where} imports "${specifier}": a package never reaches into apps/`),
      OutOfPackage: ({ where, specifier }) =>
        err(
          `  ${where} imports "${specifier}": a relative path never reaches into another package. Import it by that package's name, from what that package exports (imports.md, IM-6)`
        ),
      Undeclared: ({ where, imported, name }) => err(`  ${where} imports ${imported}, which ${name} does not declare`),
      UndeclaredThirdParty: ({ where, imported, name }) =>
        err(`  ${where} imports ${imported}, which ${name} does not declare (add it where it is used)`),
      TestOnly: ({ where, imported, name }) =>
        err(
          `  ${where} imports ${imported}, which ${name} declares only for its tests (devDependencies): declare it in dependencies, or keep it in test`
        ),
      ImportedAgainstRow: ({ where, imported }) => err(`  ${where} imports ${imported}, which its layer may not use`),
      ClosedKind: ({ where, specifier, ending, from, importedBy }) =>
        err(
          `  ${where} imports ${specifier}, a .${ending}.ts file: ${importerName(from)} never loads one (${A.join(importedBy, ", ")} may; Kinds.schema.ts). Write \`import type\` if only its types are read`
        ),
      ForeignHostFile: ({ where, specifier }) =>
        err(
          `  ${where} imports ${specifier}, which is not a .table.ts file: a host imports another context's host for its tables alone, so a foreign key across contexts is typed (docs/standards/tables.md, TB-3). Reach the rest through that context's contract`
        ),
      DrizzleOutside: ({ where, imported }) =>
        err(
          `  ${where} imports ${imported}: Drizzle is imported only in @beep/d1, @beep/better-auth, @beep/postgres, a host, an app's src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4). Here a stored row is its row schema, an Effect Schema; its table goes in its context's host, as <Name>.table.ts`
        ),
      DeclaresDrizzle: ({ name, dependency }) =>
        err(
          `  ${name} declares ${dependency}: only @beep/d1, @beep/better-auth, @beep/postgres, a host and an app declare Drizzle (docs/standards/tables.md, TB-4). Take it out, and name a stored row by its row schema, an Effect Schema`
        ),
      TableOutside: ({ where, specifier, ending }) =>
        err(
          `  ${where} imports ${specifier}, a .${ending}.ts file, which loads Drizzle: the app reads a host's tables only in its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4)`
        ),
      TableReexport: ({ where, specifier }) =>
        err(
          `  ${where} re-exports ${specifier}, which is not a .table.ts file: a table file hands on tables alone, since another context's host may import it (docs/standards/tables.md, TB-2 and TB-3)`
        ),
      DriverServerHalf: ({ where, specifier }) =>
        err(
          `  ${where} imports ${specifier}: a web package imports only a driver's browser half (${A.join(webDriverEntries, ", ")}), since the rest of @beep/d1, @beep/better-auth and @beep/postgres runs on Drizzle (docs/standards/tables.md, TB-4)`
        ),
      HostOutside: ({ where, specifier }) =>
        err(
          `  ${where} imports ${specifier}, an entry of a host, which loads Drizzle: the app imports a host, a type included, only on its server side, ${serverSide} (docs/standards/tables.md, TB-4). Move this file there, or reach the context through its contract, its domain or its web package`
        ),
      BrowserServerHalf: ({ where, specifier }) =>
        err(
          `  ${where} imports ${specifier}: the app's browser code, outside its server side (${serverSide}), imports only a driver's browser half (${A.join(webDriverEntries, ", ")}), since the rest of @beep/d1, @beep/better-auth and @beep/postgres runs on Drizzle (docs/standards/tables.md, TB-4). Move this file to the server side, or in the browser write one of the browser half's entries`
        ),
      OneFileKey: ({ where, key, layer }) =>
        err(
          `  ${where} exports ${key}, a key that names one file: a ${layer} exports one pattern key for each kind it opens, as "./*.port": "./src/*.port.ts" (decision 25b)`
        ),
      NotAKindPattern: ({ where, key, layer }) =>
        err(
          `  ${where} exports ${key}: a ${layer}'s pattern key is "./*.<kind>": "./src/*.<kind>.ts", for a kind whose exportedBy names a ${layer} (Kinds.schema.ts)`
        ),
      DeclaresScratchpad: ({ name, dependency }) =>
        err(`  ${name} declares ${dependency}: nothing depends on the scratchpad. Move what it needs into a package`),
      IntoScratchpad: ({ where, specifier }) =>
        err(
          `  ${where} imports "${specifier}": nothing imports from the scratchpad. An experiment's code graduates into a package first`
        ),
      IntoTests: ({ where, specifier }) =>
        err(
          `  ${where} reaches "${specifier}", in its package's test folder: a package's source never leans on its tests, since one program type-checks the two together (${srcAloneDecision})`
        ),
      TestGlobal: ({ where }) =>
        err(
          `  ${where} declares a global (a declare global block, or a file with no import or export, whose declarations are all global): the source is type-checked in one program with its tests and would see it too (${srcAloneDecision}). Declare it in src if the source may use it, or give the tests a module that exports it`
        ),
      TestAugments: ({ where, module }) =>
        err(
          `  ${where} declares the module "${module}": the source is type-checked in one program with its tests and would see the declaration too (${srcAloneDecision}). Declare it in src if the source may use it`
        ),
      TestPatternOnly: ({ where, specifier, pattern, declaredIn }) =>
        err(
          `  ${where} imports "${specifier}", which only ${declaredIn}'s declare module "${pattern}" types: the source is type-checked in one program with its tests (${srcAloneDecision}). Declare "${pattern}" in src as well`
        ),
      UnknownFamily: ({ name, word, accepted }) =>
        err(
          `  ${name} ${O.match(word, { onNone: () => "names no family", onSome: (family) => `names the family "${family}", which the boundaries law does not know` })} (beep.family in its package.json): name one of ${A.join(accepted, ", ")}`
        ),
      UnknownLayer: ({ name, family, word, accepted }) =>
        err(
          `  ${name} ${O.match(word, { onNone: () => "names no layer", onSome: (layer) => `names the layer "${layer}"` })} (beep.layer in its package.json), ${A.match(
            accepted,
            {
              onEmpty: () => `and a ${family} package names none: take it out`,
              onNonEmpty: (layers) => `and a ${family} package names one of ${A.join(layers, ", ")}`
            }
          )}`
        )
    })
  }))
)

export type BoundariesFinding = typeof BoundariesFinding.Type

export declare namespace BoundariesFinding {
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"Held"`. Read the decoded payload from `workspaces`.
   *
   * @category models
   */
  export type Held = Extract<BoundariesFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `BoundariesFinding` in its serialized form, with `workspaces`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly workspaces: number
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<BoundariesFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `BoundariesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"DeclaredAgainstRow"`.
   *
   * @category models
   */
  export type DeclaredAgainstRow = Extract<BoundariesFinding, { readonly _tag: "DeclaredAgainstRow" }>
  /**
   * The wire representation of the `DeclaredAgainstRow` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DeclaredAgainstRow {
    /**
     * The `DeclaredAgainstRow` case of `BoundariesFinding` in its serialized form, with `name`, `dependency`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DeclaredAgainstRow"
      readonly name: string
      readonly dependency: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"IntoApps"`.
   *
   * @category models
   */
  export type IntoApps = Extract<BoundariesFinding, { readonly _tag: "IntoApps" }>
  /**
   * The wire representation of the `IntoApps` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace IntoApps {
    /**
     * The `IntoApps` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "IntoApps"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"Undeclared"`.
   *
   * @category models
   */
  export type Undeclared = Extract<BoundariesFinding, { readonly _tag: "Undeclared" }>
  /**
   * The wire representation of the `Undeclared` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Undeclared {
    /**
     * The `Undeclared` case of `BoundariesFinding` in its serialized form, with `where`, `imported`, `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Undeclared"
      readonly where: string
      readonly imported: string
      readonly name: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"UndeclaredThirdParty"`.
   *
   * @category models
   */
  export type UndeclaredThirdParty = Extract<BoundariesFinding, { readonly _tag: "UndeclaredThirdParty" }>
  /**
   * The wire representation of the `UndeclaredThirdParty` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UndeclaredThirdParty {
    /**
     * The `UndeclaredThirdParty` case of `BoundariesFinding` in its serialized form, with `where`, `imported`, `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UndeclaredThirdParty"
      readonly where: string
      readonly imported: string
      readonly name: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"TestOnly"`.
   *
   * @category models
   */
  export type TestOnly = Extract<BoundariesFinding, { readonly _tag: "TestOnly" }>
  /**
   * The wire representation of the `TestOnly` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TestOnly {
    /**
     * The `TestOnly` case of `BoundariesFinding` in its serialized form, with `where`, `imported`, `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TestOnly"
      readonly where: string
      readonly imported: string
      readonly name: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"ImportedAgainstRow"`.
   *
   * @category models
   */
  export type ImportedAgainstRow = Extract<BoundariesFinding, { readonly _tag: "ImportedAgainstRow" }>
  /**
   * The wire representation of the `ImportedAgainstRow` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ImportedAgainstRow {
    /**
     * The `ImportedAgainstRow` case of `BoundariesFinding` in its serialized form, with `where`, `imported`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ImportedAgainstRow"
      readonly where: string
      readonly imported: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"ClosedKind"`.
   *
   * @category models
   */
  export type ClosedKind = Extract<BoundariesFinding, { readonly _tag: "ClosedKind" }>
  /**
   * The wire representation of the `ClosedKind` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ClosedKind {
    /**
     * The `ClosedKind` case of `BoundariesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ClosedKind"
      readonly where: string
      readonly specifier: string
      readonly ending: string
      readonly from: Importer.Encoded
      readonly importedBy: ReadonlyArray<Importer.Encoded>
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"ForeignHostFile"`.
   *
   * @category models
   */
  export type ForeignHostFile = Extract<BoundariesFinding, { readonly _tag: "ForeignHostFile" }>
  /**
   * The wire representation of the `ForeignHostFile` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ForeignHostFile {
    /**
     * The `ForeignHostFile` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ForeignHostFile"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"DrizzleOutside"`.
   *
   * @category models
   */
  export type DrizzleOutside = Extract<BoundariesFinding, { readonly _tag: "DrizzleOutside" }>
  /**
   * The wire representation of the `DrizzleOutside` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DrizzleOutside {
    /**
     * The `DrizzleOutside` case of `BoundariesFinding` in its serialized form, with `where`, `imported`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DrizzleOutside"
      readonly where: string
      readonly imported: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"DeclaresDrizzle"`.
   *
   * @category models
   */
  export type DeclaresDrizzle = Extract<BoundariesFinding, { readonly _tag: "DeclaresDrizzle" }>
  /**
   * The wire representation of the `DeclaresDrizzle` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DeclaresDrizzle {
    /**
     * The `DeclaresDrizzle` case of `BoundariesFinding` in its serialized form, with `name`, `dependency`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DeclaresDrizzle"
      readonly name: string
      readonly dependency: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"TableOutside"`.
   *
   * @category models
   */
  export type TableOutside = Extract<BoundariesFinding, { readonly _tag: "TableOutside" }>
  /**
   * The wire representation of the `TableOutside` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TableOutside {
    /**
     * The `TableOutside` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`, `ending`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TableOutside"
      readonly where: string
      readonly specifier: string
      readonly ending: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"TableReexport"`.
   *
   * @category models
   */
  export type TableReexport = Extract<BoundariesFinding, { readonly _tag: "TableReexport" }>
  /**
   * The wire representation of the `TableReexport` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TableReexport {
    /**
     * The `TableReexport` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TableReexport"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"DriverServerHalf"`.
   *
   * @category models
   */
  export type DriverServerHalf = Extract<BoundariesFinding, { readonly _tag: "DriverServerHalf" }>
  /**
   * The wire representation of the `DriverServerHalf` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DriverServerHalf {
    /**
     * The `DriverServerHalf` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DriverServerHalf"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"HostOutside"`.
   *
   * @category models
   */
  export type HostOutside = Extract<BoundariesFinding, { readonly _tag: "HostOutside" }>
  /**
   * The wire representation of the `HostOutside` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HostOutside {
    /**
     * The `HostOutside` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HostOutside"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"BrowserServerHalf"`.
   *
   * @category models
   */
  export type BrowserServerHalf = Extract<BoundariesFinding, { readonly _tag: "BrowserServerHalf" }>
  /**
   * The wire representation of the `BrowserServerHalf` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BrowserServerHalf {
    /**
     * The `BrowserServerHalf` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BrowserServerHalf"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"OneFileKey"`.
   *
   * @category models
   */
  export type OneFileKey = Extract<BoundariesFinding, { readonly _tag: "OneFileKey" }>
  /**
   * The wire representation of the `OneFileKey` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OneFileKey {
    /**
     * The `OneFileKey` case of `BoundariesFinding` in its serialized form, with `where`, `key`, `layer`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OneFileKey"
      readonly where: string
      readonly key: string
      readonly layer: Layer.Encoded
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"NotAKindPattern"`.
   *
   * @category models
   */
  export type NotAKindPattern = Extract<BoundariesFinding, { readonly _tag: "NotAKindPattern" }>
  /**
   * The wire representation of the `NotAKindPattern` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotAKindPattern {
    /**
     * The `NotAKindPattern` case of `BoundariesFinding` in its serialized form, with `where`, `key`, `layer`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotAKindPattern"
      readonly where: string
      readonly key: string
      readonly layer: Layer.Encoded
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"DeclaresScratchpad"`.
   *
   * @category models
   */
  export type DeclaresScratchpad = Extract<BoundariesFinding, { readonly _tag: "DeclaresScratchpad" }>
  /**
   * The wire representation of the `DeclaresScratchpad` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DeclaresScratchpad {
    /**
     * The `DeclaresScratchpad` case of `BoundariesFinding` in its serialized form, with `name`, `dependency`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DeclaresScratchpad"
      readonly name: string
      readonly dependency: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"IntoScratchpad"`.
   *
   * @category models
   */
  export type IntoScratchpad = Extract<BoundariesFinding, { readonly _tag: "IntoScratchpad" }>
  /**
   * The wire representation of the `IntoScratchpad` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace IntoScratchpad {
    /**
     * The `IntoScratchpad` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "IntoScratchpad"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"OutOfPackage"`.
   *
   * @category models
   */
  export type OutOfPackage = Extract<BoundariesFinding, { readonly _tag: "OutOfPackage" }>
  /**
   * The wire representation of the `OutOfPackage` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OutOfPackage {
    /**
     * The `OutOfPackage` case of `BoundariesFinding` in its serialized form, with `where`, `specifier`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OutOfPackage"
      readonly where: string
      readonly specifier: string
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"UnknownFamily"`.
   *
   * @category models
   */
  export type UnknownFamily = Extract<BoundariesFinding, { readonly _tag: "UnknownFamily" }>
  /**
   * The wire representation of the `UnknownFamily` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownFamily {
    /**
     * The `UnknownFamily` case of `BoundariesFinding` in its serialized form, with `name`, `word`, `accepted`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownFamily"
      readonly name: string
      readonly word: O.Option<string>
      readonly accepted: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `BoundariesFinding` to records whose `_tag` is `"UnknownLayer"`.
   *
   * @category models
   */
  export type UnknownLayer = Extract<BoundariesFinding, { readonly _tag: "UnknownLayer" }>
  /**
   * The wire representation of the `UnknownLayer` case of `BoundariesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownLayer {
    /**
     * The `UnknownLayer` case of `BoundariesFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownLayer"
      readonly name: string
      readonly family: string
      readonly word: O.Option<string>
      readonly accepted: ReadonlyArray<string>
    }
  }
  /**
   * The encoded form accepted by the `BoundariesFinding` schema.
   *
   * @see {@link BoundariesFinding} for the schema that checks the cases tagged `IntoTests` and `TestGlobal` among others
   * @category models
   */
  export type Encoded =
    | Held.Encoded
    | Refused.Encoded
    | DeclaredAgainstRow.Encoded
    | IntoApps.Encoded
    | OutOfPackage.Encoded
    | Undeclared.Encoded
    | UndeclaredThirdParty.Encoded
    | TestOnly.Encoded
    | ImportedAgainstRow.Encoded
    | ClosedKind.Encoded
    | ForeignHostFile.Encoded
    | DrizzleOutside.Encoded
    | DeclaresDrizzle.Encoded
    | TableOutside.Encoded
    | TableReexport.Encoded
    | DriverServerHalf.Encoded
    | HostOutside.Encoded
    | BrowserServerHalf.Encoded
    | OneFileKey.Encoded
    | NotAKindPattern.Encoded
    | DeclaresScratchpad.Encoded
    | IntoScratchpad.Encoded
    | { readonly _tag: "IntoTests"; readonly where: string; readonly specifier: string }
    | { readonly _tag: "TestGlobal"; readonly where: string }
    | { readonly _tag: "TestAugments"; readonly where: string; readonly module: string }
    | {
        readonly _tag: "TestPatternOnly"
        readonly where: string
        readonly specifier: string
        readonly pattern: string
        readonly declaredIn: string
      }
    | UnknownFamily.Encoded
    | UnknownLayer.Encoded
}

// What one file declares for the whole program it is type-checked in, read from its syntax tree and its comments: the
// modules it names in `declare module "x"`, whether it declares anything global, and the files its
// `/// <reference path>` lines pull in. One program type-checks a package's source with its tests, so the rules of
// `IntoTests`, `TestGlobal`, `TestAugments` and `TestPatternOnly` hold what the source's own program proved.
/** What a file declares for every file of its program. */
interface ProgramDeclarations {
  /** The names in its `declare module "x"` blocks, as written: `*?raw`, `effect/Schema`. */
  readonly modules: ReadonlyArray<string>
  /** Whether it declares anything global: a `declare global` block, or a statement of a script. */
  readonly global: boolean
  /** The paths of its `/// <reference path="…" />` lines, as written. */
  readonly references: ReadonlyArray<string>
}

const moduleDeclarations = (node: Node): ReadonlyArray<Node> =>
  A.appendAll(
    node.type === "TSModuleDeclaration" ? A.of(node) : A.empty<Node>(),
    A.flatMap(children(node), moduleDeclarations)
  )

/** `declare module "x"`: the one statement of a script that declares nothing global. */
const namesAModule = (statement: Node): boolean =>
  statement.type === "TSModuleDeclaration" && child(statement, "id").pipe(O.flatMap(stringValueOf), O.isSome)

/** `/ <reference path="x" />`: a line comment's text after its two slashes. */
const referencePattern = /^\/\s*<reference\s+path\s*=\s*["']([^"']+)["']\s*\/>\s*$/

const referenceOf = (comment: unknown): O.Option<string> =>
  O.liftPredicate(comment, P.isObject).pipe(
    O.filter((line) => line["type"] === "Line"),
    O.flatMap((line) => O.liftPredicate(line["value"], P.isString)),
    O.flatMap((text) => O.fromNullishOr(referencePattern.exec(text))),
    O.flatMap((match) => O.fromNullishOr(match[1]))
  )

/**
 * The modules `source` declares, whether it declares a global, and the files it references.
 */
const readDeclarations = (input: { readonly file: string; readonly source: string }): ProgramDeclarations => {
  const parsed = parseSync(input.file, input.source)
  const declared = isNode(parsed.program) ? moduleDeclarations(parsed.program) : A.empty<Node>()
  const statements = isNode(parsed.program) ? nodes(parsed.program["body"]) : A.empty<Node>()
  const script = !parsed.module.hasModuleSyntax && A.some(statements, P.not(namesAModule))
  return {
    modules: A.getSomes(
      A.map(declared, (node) => (node["kind"] === "global" ? O.none() : O.flatMap(child(node, "id"), stringValueOf)))
    ),
    global: script || A.some(declared, (node) => node["kind"] === "global"),
    references: A.getSomes(A.map(A.isArray(parsed.comments) ? parsed.comments : [], referenceOf))
  }
}

/**
 * Whether a specifier is answered by a `declare module` name: the same text, or a name with one `*` whose two sides start
 * and end the specifier, as TypeScript matches an ambient module's pattern.
 */
const answeredBy: {
  (declared: string): (specifier: string) => boolean
  (specifier: string, declared: string): boolean
} = dual(2, (specifier: string, declared: string): boolean => {
  const [before, after] = Str.split("*")(declared)
  return after === undefined
    ? declared === specifier
    : specifier.length >= before.length + after.length &&
        Str.startsWith(before)(specifier) &&
        Str.endsWith(after)(specifier)
})

/** The app's server side, as a refusal names it: where it may import a host (`hostAppPlaces`). */
const serverSide =
  "its src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and anywhere in apps/model/"

/** The decision the four rules of a package's tests answer to, as a refusal names it. */
const srcAloneDecision =
  "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md"

const importerName = (from: Importer): string => (from === "app" ? "the app" : `a ${from} package`)

/**
 * The families with no layer and nothing of their own to tell apart: the foundation, the kernel, a driver, the web kit,
 * the repository's tools, its infrastructure and its ontology.
 */
const PlainFamily = FamilyName.pick(["foundation", "kernel", "drivers", "web-kit", "tooling", "infra", "ontology"])
type PlainFamily = typeof PlainFamily.Type

/**
 * What a workspace is, for the boundaries table
 *
 * **Details**
 *
 * What a workspace is, for the table: an app, a layer of a context (with the context it belongs to), a package of the
 * design system (with its layer when it names one), or a package of one of the plain families.
 *
 * @see {@link WorkspaceKind.Encoded} for the input alternatives including `App.Encoded` and `Context.Encoded`
 * @category models
 */
export const WorkspaceKind = S.TaggedUnion({
  App: {},
  Context: {
    context: S.Option(S.String).pipe(S.annotateKey({ description: "The context it belongs to, as beep.context says" })),
    layer: ContextLayer.pipe(S.annotateKey({ description: "Its layer of the context" }))
  },
  UiSystem: {
    layer: S.Option(UiSystemLayer).pipe(S.annotateKey({ description: "Its layer of the design system, when named" }))
  },
  Plain: {
    family: PlainFamily.pipe(S.annotateKey({ description: "Its family" }))
  }
}).pipe(
  $I.annotate("WorkspaceKind", { description: "What a workspace is, for the boundaries table" }),
  withStatics((schema) => ({
    /** The family a kind is, as `beep.family` names it. */
    familyOf: schema.match({
      App: (): FamilyName => "app",
      Context: (): FamilyName => "context",
      UiSystem: (): FamilyName => "ui-system",
      Plain: ({ family }): FamilyName => family
    }),
    /** Who a workspace is to the registry of kinds: the app, a layer of a context, or nobody it has a row for. */
    importerOf: schema.match({
      App: () => O.some<Importer>("app"),
      Context: ({ layer }) => O.some<Importer>(layer),
      UiSystem: () => O.none<Importer>(),
      Plain: () => O.none<Importer>()
    })
  }))
)

export type WorkspaceKind = typeof WorkspaceKind.Type

export declare namespace WorkspaceKind {
  /**
   * Narrows `WorkspaceKind` to records whose `_tag` is `"App"`.
   *
   * @category models
   */
  export type App = Extract<WorkspaceKind, { readonly _tag: "App" }>
  /**
   * Narrows `WorkspaceKind` to records whose `_tag` is `"Context"`.
   *
   * @category models
   */
  export type Context = Extract<WorkspaceKind, { readonly _tag: "Context" }>
  /**
   * Narrows `WorkspaceKind` to records whose `_tag` is `"UiSystem"`.
   *
   * @category models
   */
  export type UiSystem = Extract<WorkspaceKind, { readonly _tag: "UiSystem" }>
  /**
   * Narrows `WorkspaceKind` to records whose `_tag` is `"Plain"`.
   *
   * @category models
   */
  export type Plain = Extract<WorkspaceKind, { readonly _tag: "Plain" }>
  /**
   * The wire representation of the `App` case of `WorkspaceKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace App {
    /**
     * The `App` case of `WorkspaceKind` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "App"
    }
  }
  /**
   * The wire representation of the `Context` case of `WorkspaceKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Context {
    /**
     * The `Context` case of `WorkspaceKind` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Context"
      readonly context: O.Option<string>
      readonly layer: ContextLayer.Encoded
    }
  }
  /**
   * The wire representation of the `UiSystem` case of `WorkspaceKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UiSystem {
    /**
     * The `UiSystem` case of `WorkspaceKind` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UiSystem"
      readonly layer: O.Option<UiSystemLayer.Encoded>
    }
  }
  /**
   * The wire representation of the `Plain` case of `WorkspaceKind` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Plain {
    /**
     * The `Plain` case of `WorkspaceKind` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Plain"
      readonly family: Exclude<FamilyName.Encoded, "app" | "context" | "ui-system">
    }
  }
  /**
   * The encoded form accepted by the `WorkspaceKind` schema.
   *
   * @see {@link WorkspaceKind} for the schema that distinguishes the cases including `App.Encoded` and `Context.Encoded`
   * @category models
   */
  export type Encoded = App.Encoded | Context.Encoded | UiSystem.Encoded | Plain.Encoded
}

/** The layer of a context a kind is, when it is a context's package. */
const contextLayerOf = (kind: WorkspaceKind): O.Option<ContextLayer> =>
  WorkspaceKind.guards.Context(kind) ? O.some(kind.layer) : O.none()

export type Unknown = Data.TaggedEnum<{
  readonly Family: { readonly word: O.Option<string> }
  readonly Layer: {
    readonly family: FamilyName
    readonly word: O.Option<string>
    readonly accepted: ReadonlyArray<string>
  }
}>

/**
 * Why a workspace's `beep` block is not one the table knows: its family, or its layer for that family.
 *
 * @category models
 */
export const Unknown = Data.taggedEnum<Unknown>()

/**
 * What a workspace is, for the table: an app by its folder, or what its `beep` block says. A family the table does not
 * know, a layer its family does not take, or a context's package with no layer is refused, each with the words that
 * are accepted.
 *
 * @category getters
 */
export const kindOf = (workspace: Pick<Workspace, "dir" | "manifest">): Result.Result<WorkspaceKind, Unknown> => {
  if (Str.includes("/apps/")(workspace.dir)) return Result.succeed(WorkspaceKind.cases.App.make({}))
  const family = O.flatMap(workspace.manifest.beep, (block) => block.family)
  const context = O.flatMap(workspace.manifest.beep, (block) => block.context)
  const layer = O.flatMap(workspace.manifest.beep, (block) => block.layer)
  // None of the plain families takes a layer: one named is refused.
  const plainOf = (named: PlainFamily): Result.Result<WorkspaceKind, Unknown> =>
    O.isSome(layer)
      ? Result.fail(Unknown.Layer({ family: named, word: layer, accepted: [] }))
      : Result.succeed(WorkspaceKind.cases.Plain.make({ family: named }))
  return family.pipe(
    O.filter(FamilyName.is),
    O.match({
      onNone: () => Result.fail(Unknown.Family({ word: family })),
      onSome: (named) =>
        FamilyName.match(named, {
          app: () => Result.succeed(WorkspaceKind.cases.App.make({})),
          context: () =>
            layer.pipe(
              O.filter(ContextLayer.is),
              O.match({
                onNone: () =>
                  Result.fail(Unknown.Layer({ family: named, word: layer, accepted: ContextLayer.literals })),
                onSome: (contextLayer) =>
                  Result.succeed(WorkspaceKind.cases.Context.make({ context, layer: contextLayer }))
              })
            ),
          "ui-system": () =>
            O.match(layer, {
              onNone: () => Result.succeed(WorkspaceKind.cases.UiSystem.make({ layer: O.none() })),
              onSome: (word) =>
                UiSystemLayer.is(word)
                  ? Result.succeed(WorkspaceKind.cases.UiSystem.make({ layer: O.some(word) }))
                  : Result.fail(Unknown.Layer({ family: named, word: layer, accepted: UiSystemLayer.literals }))
            }),
          foundation: () => plainOf("foundation"),
          kernel: () => plainOf("kernel"),
          drivers: () => plainOf("drivers"),
          "web-kit": () => plainOf("web-kit"),
          tooling: () => plainOf("tooling"),
          infra: () => plainOf("infra"),
          ontology: () => plainOf("ontology")
        })
    })
  )
}

/** The finding a workspace's unknown word gives, under its name. */
const unknownFinding: {
  (name: string): (unknown: Unknown) => BoundariesFinding
  (unknown: Unknown, name: string): BoundariesFinding
} = dual(2, (unknown: Unknown, name: string): BoundariesFinding =>
  Unknown.$match(unknown, {
    Family: ({ word }) => BoundariesFinding.cases.UnknownFamily.make({ name, word, accepted: FamilyName.literals }),
    Layer: ({ family, word, accepted }) => BoundariesFinding.cases.UnknownLayer.make({ name, family, word, accepted })
  })
)

/**
 * A context package's row. Neither a domain nor a host reads another context's domain, where that domain's aggregates and
 * Api live: one model asks another only through its Api (the public model boundary), and the Layer that joins two models lives in the
 * model's Worker, an app, which may import both (host-09).
 */
const contextMay: {
  (b: WorkspaceKind): (a: WorkspaceKind.Context) => boolean
  (a: WorkspaceKind.Context, b: WorkspaceKind): boolean
} = dual(2, (a: WorkspaceKind.Context, b: WorkspaceKind): boolean => {
  const to = WorkspaceKind.familyOf(b)
  const toLayer = contextLayerOf(b)
  // Two packages of one context: the same context, or both of none, as the table read it before it was typed.
  const own = WorkspaceKind.guards.Context(b) && O.makeEquivalence(Str.Equivalence)(a.context, b.context)
  const ownLayerIs = (layers: ReadonlyArray<ContextLayer>): boolean =>
    own && O.exists(toLayer, (layer) => A.contains(layers, layer))
  if (FamilyName.is.kernel(to)) return true
  return ContextLayer.match(a.layer, {
    contract: () => false,
    domain: () => ownLayerIs(["contract"]),
    // Another context's host too, for its `.table.ts` files and nothing else (`tablesOnly`).
    host: () =>
      ownLayerIs(["domain", "contract"]) ||
      O.exists(toLayer, ContextLayer.is.contract) ||
      (!own && O.exists(toLayer, ContextLayer.is.host)) ||
      FamilyName.is.drivers(to),
    local: () => ownLayerIs(["contract", "domain"]) || FamilyName.is.drivers(to),
    web: () =>
      ownLayerIs(["contract", "domain", "local"]) ||
      FamilyName.is["ui-system"](to) ||
      FamilyName.is["web-kit"](to) ||
      // The entry-point check below restricts browser imports from drivers.
      FamilyName.is.drivers(to)
  })
})

/**
 * Whether a workspace of kind `a` may depend on one of kind `b`.
 *
 * **Details**
 *
 * Repository commands are run by the root. The documentation model is shared by the CLI and the reference app.
 * Nothing depends on `infra` either: it declares what is deployed, so nothing that is deployed may import it, the
 * app included; the app's stack test is the one exception, made outside this table (`localStackEntry`). An `infra`
 * package itself may use the foundation and nothing else, but for the model's Worker, also made outside this table
 * (`workerEntry`).
 *
 * Nothing depends on `ontology` either, the app included (decision 9; report 14 section 7.2): it projects the
 * vocabulary into generated files and holds the ontology's gates, so it is run, never imported. The rule has no
 * notion of a test, so a test outside the package may not import it either. An `ontology` package may use the
 * foundation, the kernel (where the vocabulary and the records it reads live) and a context's contract package.
 *
 * @category predicates
 */
export const allowed =
  (a: WorkspaceKind) =>
  (b: WorkspaceKind): boolean => {
    const to = WorkspaceKind.familyOf(b)
    if (FamilyName.is.tooling(to) || FamilyName.is.infra(to)) return false
    if (FamilyName.is.ontology(to)) return false
    if (WorkspaceKind.guards.App(a)) return true
    if (FamilyName.is.app(to)) return false
    if (FamilyName.is.foundation(to)) return true
    return WorkspaceKind.match(a, {
      App: () => true,
      Context: (context) => contextMay(context, b),
      UiSystem: () => FamilyName.is["ui-system"](to),
      Plain: ({ family }) =>
        PlainFamily.match(family, {
          ontology: () => FamilyName.is.kernel(to) || O.exists(contextLayerOf(b), ContextLayer.is.contract),
          drivers: () => FamilyName.is.drivers(to),
          "web-kit": () => FamilyName.is.kernel(to),
          foundation: () => false,
          kernel: () => false,
          tooling: () => false,
          infra: () => false
        })
    })
  }

interface WorkspaceEdge {
  readonly from: WorkspaceKind
  readonly to: WorkspaceKind
  readonly caller: string
  readonly target: string
}

const storageEdge = ({ from, to, caller, target }: WorkspaceEdge): boolean => {
  if (target === "@beep/pglite") return caller === "@inventory/catalog-local"
  if (target === "@inventory/catalog-local")
    return caller === "@inventory/catalog-web" || WorkspaceKind.guards.App(from)
  return !O.exists(contextLayerOf(from), ContextLayer.is.local) || !FamilyName.is.drivers(WorkspaceKind.familyOf(to))
}

/**
 * Whether the workspace row permits this named dependency, including the documentation model exception.
 *
 * @category predicates
 */
export const allowedDependency = (input: WorkspaceEdge): boolean => {
  if (input.target === "@beep/doc-model" && A.contains(["@beep/repo-cli", "@inventory/docs"], input.caller)) return true
  return storageEdge(input) && allowed(input.from)(input.to)
}

/** The package name of `target` when `source` cannot depend on it according to `allowed`. */
const isDeniedTarget =
  (input: { readonly source: Workspace; readonly sourceKind: WorkspaceKind }) =>
  (target: Workspace): O.Option<string> => {
    if (target.dir === input.source.dir) return O.none()
    if (O.makeEquivalence(Str.Equivalence)(target.manifest.name, input.source.manifest.name)) return O.none()
    return O.all({
      name: target.manifest.name,
      targetKind: Result.getSuccess(kindOf(target))
    }).pipe(
      O.filter(({ targetKind }) => !allowed(input.sourceKind)(targetKind)),
      O.map(({ name }) => name)
    )
  }

/**
 * Sorted, unique names of workspaces that `source` may not depend on according to `kindOf` and `allowed`.
 *
 * @category getters
 */
export const deniedWorkspaceNamesFor = (input: {
  readonly source: Workspace
  readonly workspaces: ReadonlyArray<Workspace>
}): Result.Result<ReadonlyArray<string>, Unknown> =>
  Result.map(kindOf(input.source), (sourceKind) =>
    A.sort(
      A.dedupe(
        A.filterMap(input.workspaces, Filter.fromPredicateOption(isDeniedTarget({ source: input.source, sourceKind })))
      ),
      Order.String
    )
  )

/**
 * Names the local infrastructure entry that an app may declare as a development dependency and import in its
 * stack tests. The app’s deployed source cannot depend on its deployment stack.
 *
 * @category constants
 */
export const localStackEntry = "InventoryDev"

/**
 * Names the one app export that infrastructure source may import. The stack needs the model Worker class
 * to deploy it and bind it to the site Worker.
 *
 * @category constants
 */
export const workerEntry = "Worker"

/**
 * Names the model app whose Worker entry the infrastructure stack may import to deploy it and bind the site.
 * Other entry points of the model app remain private to it.
 *
 * @category constants
 */
export const modelApp = "@inventory/model-app"

/**
 * Allows one host to import another context’s table definitions for typed foreign keys. The exception covers
 * table files only, including when the import is type-only or appears in a test.
 *
 * **Details**
 *
 * decision: tables-live-in-each-contexts-host
 *
 * @category constants
 */
export const tablesOnly = "table"

/**
 * Lists the packages that load Drizzle, including the Better Auth adapter. Importing an adapter from a shared
 * contract could otherwise pull the database implementation into a browser bundle.
 *
 * **Details**
 *
 * decision: a-law-keeps-drizzle-out-of-contract-domain-kernel-and-web
 *
 * @category constants
 */
export const drizzlePackages: ReadonlyArray<string> = ["drizzle-orm", "drizzle-kit", "@better-auth/drizzle-adapter"]

/**
 * The three drivers that may import Drizzle: the D1 driver, which holds the Drizzle service and its batch bridge, the
 * Better Auth driver, which runs Better Auth on its Drizzle adapter, and the PostgreSQL driver, which runs Drizzle's
 * builders inside its transactions.
 *
 * @category constants
 */
export const drizzleDrivers: ReadonlyArray<string> = ["@beep/d1", "@beep/better-auth", "@beep/postgres"]

/**
 * The entries of other packages that load Drizzle, held as its packages are: Better Auth's own subpath re-exports its
 * Drizzle adapter, and Alchemy's Better Auth layer of that name imports it.
 *
 * @category constants
 */
export const drizzleEntries: ReadonlyArray<string> = [
  "better-auth/adapters/drizzle",
  "@alchemy.run/better-auth/Drizzle"
]

/**
 * What of Drizzle a module specifier names: its package, or one of `drizzleEntries` (or a path under one).
 *
 * **Example** (Identifying the package behind a Drizzle subpath)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { drizzleNamed } from "./Boundaries.check.ts"
 *
 * drizzleNamed("drizzle-orm/sqlite-core") // => O.some("drizzle-orm")
 * drizzleNamed("better-auth/adapters/drizzle") // => O.some("better-auth/adapters/drizzle")
 * ```
 *
 * @category getters
 */
export const drizzleNamed = (specifier: string): O.Option<string> =>
  packageNameOf(specifier).pipe(
    O.filter((name) => A.contains(drizzlePackages, name)),
    O.orElse(() =>
      A.findFirst(drizzleEntries, (entry) => specifier === entry || Str.startsWith(`${entry}/`)(specifier))
    )
  )

/**
 * Lists the Better Auth driver entries that web code may import without loading the server-side adapter.
 *
 * **Details**
 *
 * decision: the-apps-browser-code-takes-only-a-drivers-browser-half
 *
 * @category constants
 */
export const webDriverEntries: ReadonlyArray<string> = ["@beep/better-auth/Client", "@beep/better-auth/ClientSchema"]

/** A package.json's `imports` map, when it has one. */
class ImportsMap extends S.Opaque<ImportsMap, { readonly brand: unique symbol }>()(
  S.Struct({
    imports: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The package's # aliases, each to its target" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  }).pipe($I.annotate("ImportsMap", { description: "The imports map of a package.json" }))
) {}

/** The folders of a workspace the law does not read: installed packages, hidden folders, and a build's output. */
const unread = (name: string): boolean =>
  name === "node_modules" || name === "dist" || name === "coverage" || Str.startsWith(".")(name)

/**
 * Where in an app Drizzle may be imported, from the app's folder: its server, its CLI, and drizzle-kit's file.
 *
 * @category predicates
 */
export const drizzleInApp = (path: string): boolean =>
  Str.startsWith("src/server/")(path) || Str.startsWith("cli/")(path) || path === "drizzle.config.ts"

/**
 * Adds the inventory app’s server tests and the model Worker’s source to the usual application server, CLI
 * and database configuration locations that can import Drizzle and host tables.
 *
 * **Details**
 *
 * decision: drizzle-is-allowed-in-the-apps-server-tests-and-the-model-worker
 *
 * @category constants
 */
export const drizzleAppPlaces: ReadonlyArray<string> = ["apps/inventory/test/server/", "apps/model/src/"]

/**
 * Adds the inventory app’s server tests and the entire model Worker app to the locations that may import a
 * host or a server-side driver entry. The narrower Drizzle rule still applies to database imports.
 *
 * **Details**
 *
 * decision: the-app-imports-a-host-only-on-its-server-side
 *
 * @category constants
 */
export const hostAppPlaces: ReadonlyArray<string> = ["apps/inventory/test/server/", "apps/model/"]

/**
 * Whether a workspace is a context's host.
 *
 * @category predicates
 */
export const isHost = (kind: WorkspaceKind): boolean =>
  WorkspaceKind.guards.Context(kind) && ContextLayer.is.host(kind.layer)

/**
 * Whether the registry closes the file an entry of a context's package names to an importer: the finding's parts when
 * it does. The ending of a kind under an older name (`renamed`) is asked as that kind.
 *
 * @category getters
 */
export const closedTo = ({
  from,
  target
}: {
  readonly from: Importer
  readonly target: string
}): O.Option<{ readonly ending: string; readonly importedBy: ReadonlyArray<Importer> }> =>
  O.flatMap(endingOf(target), (ending) =>
    R.get(
      kinds,
      O.getOrElse(R.get(renamed, ending), () => ending)
    ).pipe(
      O.filter((kind) => !A.contains(kind.importedBy, from)),
      O.map((kind) => ({ ending, importedBy: kind.importedBy }))
    )
  )

/** A pattern key of `exports`: what comes before its one `*`, and after. */
class KeyPattern extends S.Opaque<KeyPattern, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.String.pipe(S.annotateKey({ description: "What the key holds before its *" })),
    suffix: S.String.pipe(S.annotateKey({ description: "What the key holds after its *" }))
  }).pipe($I.annotate("KeyPattern", { description: "A pattern key of exports, split at its one *" }))
) {}
/** `KeyPattern` as it is written. */
declare namespace KeyPattern {
  export interface Encoded {
    readonly prefix: string
    readonly suffix: string
  }
}

/** A key of `exports` written as a pattern, read at its one `*`; a key with no `*`, or two, is no pattern. */
const PatternKeyText = S.String.check(S.isPattern(/^[^*]*\*[^*]*$/, { expected: "a key with one *" })).pipe(
  S.decodeTo(S.toType(KeyPattern), {
    decode: SchemaGetter.transform((key: string) => {
      const parts = Str.split("*")(key)
      return KeyPattern.make({ prefix: A.headNonEmpty(parts), suffix: A.lastNonEmpty(parts) })
    }),
    encode: SchemaGetter.transform(({ prefix, suffix }: KeyPattern.Encoded) => `${prefix}*${suffix}`)
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** A key of `exports` written as a pattern, split at its one `*`. */
const patternOf = (key: string): O.Option<KeyPattern> => PatternKeyText.decodeOption(key)

/**
 * The target an entry of `exports` gives a subpath, as node resolves it: the key as written, else the pattern whose
 * prefix and suffix the subpath has, the longest prefix first, with its `*` written as what the subpath holds there.
 * The ending of a specifier matched by a pattern identifies its module kind.
 *
 * @category getters
 */
export const resolveExport = ({
  exports,
  subpath
}: {
  readonly exports: R.ReadonlyRecord<string, unknown>
  readonly subpath: string
}): O.Option<unknown> =>
  O.orElse(R.get(exports, subpath), () =>
    A.head(
      A.sort(
        A.filterMap(
          R.toEntries(exports),
          Filter.fromPredicateOption(([key, target]) =>
            patternOf(key).pipe(
              O.filter(
                ({ prefix, suffix }) =>
                  Str.startsWith(prefix)(subpath) &&
                  Str.endsWith(suffix)(subpath) &&
                  Str.length(subpath) > Str.length(prefix) + Str.length(suffix)
              ),
              O.map(({ prefix, suffix }) => ({
                prefix,
                target: P.isString(target)
                  ? Str.replaceAll(
                      "*",
                      Str.slice(Str.length(prefix), Str.length(subpath) - Str.length(suffix))(subpath)
                    )(target)
                  : target
              }))
            )
          )
        ),
        Order.mapInput(Order.flip(Order.Number), ({ prefix }: { readonly prefix: string }) => Str.length(prefix))
      )
    ).pipe(O.map(({ target }) => target))
  )

/** The layers whose `exports` are a pattern key for each kind they open, and nothing else (decision 25b). */
const patterned: ReadonlyArray<Layer> = ["domain", "contract"]

/**
 * Recognizes a null export that closes an internal folder. Node uses its more specific prefix in preference
 * to the general kind pattern, keeping both top-level and nested internal modules private.
 */
const shutsInternal = ({ key, target }: { readonly key: string; readonly target: unknown }): boolean =>
  P.isNull(target) &&
  (key === "./internal/*" || (Str.startsWith("./")(key) && Str.endsWith("/internal/*")(key))) &&
  !Str.includes("*")(Str.slice(0, -1)(key))

/**
 * What a domain's or a contract's `exports` holds that decision 25b does not: a key that names one file, or a pattern
 * that is not the registry's for a kind the layer opens (`patternKey`, `exportedBy`; read by `readPatternKey`, which
 * `laws pattern-keys` reads a UI package's keys by too). The package manifest is the one explicit file export allowed, and a
 * key that shuts an `internal/` folder (`shutsInternal`) opens no kind. A UI
 * package's keys are `laws pattern-keys`', and the kit's vendored keys `laws exports`'.
 *
 * @category getters
 */
export const keysAgainstKinds = ({
  where,
  layer,
  exports
}: {
  readonly where: string
  readonly layer: Layer
  readonly exports: R.ReadonlyRecord<string, unknown>
}): ReadonlyArray<BoundariesFinding> =>
  A.contains(patterned, layer)
    ? A.flatMap(R.toEntries(exports), ([key, target]) => {
        if (key === "./package.json" && target === "./package.json") return A.empty<BoundariesFinding>()
        if (shutsInternal({ key, target })) return A.empty<BoundariesFinding>()
        if (!Str.includes("*")(key)) return A.of(BoundariesFinding.cases.OneFileKey.make({ where, key, layer }))
        return PatternReading.guards.Opened(readPatternKey({ key, target, layer }))
          ? A.empty<BoundariesFinding>()
          : A.of(BoundariesFinding.cases.NotAKindPattern.make({ where, key, layer }))
      })
    : A.empty<BoundariesFinding>()

const Declared = S.Record(S.String, S.String).pipe(S.withDecodingDefaultKey(Effect.succeed({})))
/** The part of the root manifest this rule reads: what it declares for every workspace. */
class RootDeclared extends S.Opaque<RootDeclared, { readonly brand: unique symbol }>()(
  S.Struct({ dependencies: Declared, devDependencies: Declared }).pipe(
    $I.annotate("RootDeclared", {
      description: "The part of the root manifest this rule reads: what it declares for every workspace."
    })
  )
) {}

// Only typed commands and schemas cross from the worker into the page.
const facadeEntries = ["@inventory/catalog-local/Draft", "@inventory/catalog-local/Workspace"]
const engines = ["@electric-sql/pglite", "@effect/sql-pglite"]
// Reads the inventory feed into the private worker's own copy.
const feedClient = "@electric-sql/client"
const enginePackages = [...engines, feedClient]
const sqlEntry = (entry: string): boolean => /^effect\/(?:unstable\/)?sql(?:\/|$)|^@effect\/sql-/.test(entry)
const browserModule = (path: string): boolean => /\.(?:browser|schema)\.ts$/.test(path)

interface StoragePolicy {
  readonly publicImports: ReadonlyArray<string>
  readonly privateEntries: ReadonlyArray<string>
  readonly testEntries: ReadonlyArray<string>
  readonly exports: R.ReadonlyRecord<string, string>
  readonly runtime: ReadonlyArray<string>
}

const driverPolicy: StoragePolicy = {
  publicImports: ["@beep/identity"],
  privateEntries: [
    "@beep/browser/Locks",
    "@beep/browser/Window",
    "@electric-sql/pglite",
    "@effect/sql-pglite/PgliteClient",
    "@effect/sql-pglite/PgliteMigrator",
    "effect/sql/SqlClient",
    "drizzle-orm/effect-pglite"
  ],
  testEntries: ["@beep/pglite/Database", "drizzle-orm/pg-core"],
  exports: { "./Database": "./src/Database.service.ts", "./package.json": "./package.json" },
  runtime: ["effect", "drizzle-orm", "@beep/browser", ...engines]
}

const catalogPolicy: StoragePolicy = {
  publicImports: ["@beep/identity", "@beep/schema", "@inventory/catalog-domain", "@inventory/catalog-contract"],
  privateEntries: ["@beep/pglite/Database", "drizzle-orm", "drizzle-orm/pg-core", feedClient],
  testEntries: facadeEntries,
  exports: {
    "./Draft": "./src/Draft.schema.ts",
    "./Workspace": "./src/Workspace.browser.ts",
    "./package.json": "./package.json"
  },
  runtime: ["effect", "drizzle-orm", "@beep/pglite", feedClient]
}

interface StorageImport {
  readonly relative: string
  readonly entry: string
  readonly imported: string
  readonly reexport: boolean
}

const publicStorageImport = ({
  imported,
  entry,
  policy
}: StorageImport & { readonly policy: StoragePolicy }): boolean =>
  A.contains(policy.publicImports, imported) || (imported === "effect" && !sqlEntry(entry))

/**
 * Checks every workspace, and the repository root's own code files and package.json, returning the findings led by a refusal, or a single finding that the boundaries held.
 *
 * @category programs
 */
export const boundaries = Effect.fn("Boundaries.boundaries")(function* (): Effect.fn.Return<
  ReadonlyArray<BoundariesFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const byName = R.fromEntries(
    A.filterMap(
      workspaces,
      Filter.fromPredicateOption((workspace) => O.map(workspace.manifest.name, (name) => [name, workspace] as const))
    )
  )
  // The workspace a path is in: the deepest whose folder holds it.
  const ownerOf = (path: string): O.Option<string> =>
    A.head(
      A.sort(
        A.filter(
          A.map(workspaces, (workspace) => workspace.dir),
          (dir) => Str.startsWith(`${dir}/`)(path)
        ),
        Order.mapInput(Order.flip(Order.Number), Str.length)
      )
    )
  // What the root declares is there for every workspace: its dependencies for code and tests alike, its
  // devDependencies (the test runner, the type-checker, the build's own tools) for tests only.
  const root = yield* repo.json(RootDeclared)(repo.join(repo.root, "package.json"))
  const rootForCode = R.keys({ ...root.dependencies })
  const rootForTests = A.appendAll(rootForCode, R.keys({ ...root.devDependencies }))
  const sources = Effect.fn("Boundaries.sources")(function* (
    dir: string
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const files = yield* repo.files(dir)
    return A.filter(
      files,
      (file) => !Str.includes("/node_modules/")(file) && !isWrittenExample(file) && ModuleFile.is(file)
    )
  })
  // The scratchpad: its folder, and its package's name when it is there.
  const scratchDir = repo.join(repo.root, scratchpadFolder)
  const scratchManifest = repo.join(scratchDir, "package.json")
  const hasScratchpad = yield* repo.exists(scratchManifest)
  const scratchName = hasScratchpad
    ? (yield* repo.json(S.Struct({ name: S.OptionFromOptionalKey(S.String) }))(scratchManifest)).name
    : O.none<string>()
  // By its name; by a path from the file; or by an alias that climbs out of its folder into the scratchpad (`@/` and
  // `#` forms, `~/`): such a path names the scratchpad's folder among its parts after a `..`.
  const intoScratchpad: {
    (specifier: string): (file: string) => boolean
    (file: string, specifier: string): boolean
  } = dual(2, (file: string, specifier: string): boolean => {
    const climbs = (path: string): boolean => {
      const parts = Str.split("/")(path)
      return A.contains(parts, "..") && A.contains(parts, scratchpadFolder)
    }
    return O.exists(
      readModuleSpecifier(specifier),
      ModuleSpecifierParts.match({
        Package: ({ name }) => O.contains(scratchName, name),
        Relative: ({ path }) => Str.startsWith(`${scratchDir}/`)(`${repo.resolve(repo.dirname(file), path)}/`),
        Alias: ({ path }) => climbs(path),
        Absolute: ({ written }) => climbs(written),
        Builtin: () => false
      })
    )
  })
  // What a file names besides its imports: the paths of `import.meta.glob`, and in a stylesheet, `@import` and
  // `@source`. Either pulls files into a build.
  const named: {
    (text: string): (file: string) => ReadonlyArray<string>
    (file: string, text: string): ReadonlyArray<string>
  } = dual(2, (file: string, text: string): ReadonlyArray<string> =>
    Str.endsWith(".css")(file)
      ? A.map(A.fromIterable(Str.matchAll(/@(?:import|source)\s+(?:url\()?["']([^"']+)["']/g)(text)), (m) => m[1] ?? "")
      : A.flatMap(
          A.fromIterable(
            Str.matchAll(/import\.meta\.glob(?:Eager)?\s*(?:<[^>]*>)?\(\s*(\[[^\]]*\]|["'`][^"'`]*["'`])/g)(text)
          ),
          (m) => A.map(A.fromIterable(Str.matchAll(/["'`]([^"'`]+)["'`]/g)(m[1] ?? "")), (g) => g[1] ?? "")
        )
  )
  /** Every way a file reaches into the scratchpad, as findings. */
  const reaching: {
    (text: string): (file: string) => ReadonlyArray<BoundariesFinding>
    (file: string, text: string): ReadonlyArray<BoundariesFinding>
  } = dual(2, (file: string, text: string): ReadonlyArray<BoundariesFinding> =>
    A.map(
      A.filter(
        A.appendAll(Str.endsWith(".css")(file) ? [] : readImports({ file, source: text }), named(file, text)),
        (specifier) => intoScratchpad(file, specifier)
      ),
      (specifier) => BoundariesFinding.cases.IntoScratchpad.make({ where: repo.relative(file, repo.root), specifier })
    )
  )
  /** A package.json's `imports` map (`#exp/*`) whose target is in the scratchpad. */
  const mappedInto: {
    (text: string): (file: string) => ReadonlyArray<BoundariesFinding>
    (file: string, text: string): ReadonlyArray<BoundariesFinding>
  } = dual(2, (file: string, text: string): ReadonlyArray<BoundariesFinding> =>
    O.match(objectOf("imports")(text), {
      onNone: () => A.empty<BoundariesFinding>(),
      onSome: (block) =>
        A.map(
          A.filter(stringsIn(block)(text), (found) => intoScratchpad(file, found.value)),
          (found) =>
            BoundariesFinding.cases.IntoScratchpad.make({
              where: repo.relative(file, repo.root),
              specifier: found.value
            })
        )
    })
  )
  // The repository's own files at its root (alchemy.run.ts is what a deploy runs) and its own package.json.
  const rootEntries = yield* repo.entries(repo.root)
  const rootFiles = A.map(
    A.filter(rootEntries, (entry) => !entry.directory && RootCodeFile.is(entry.name)),
    (entry) => entry.path
  )
  // Drizzle's rule holds at the root too: no file of it imports Drizzle, and its package.json neither declares nor maps it.
  const fromRootFiles = yield* Effect.forEach(
    rootFiles,
    (file) =>
      Effect.map(repo.text(file), (text) =>
        A.appendAll(
          reaching(file, text),
          A.map(
            A.filterMap(readImports({ file, source: text }), Filter.fromPredicateOption(drizzleNamed)),
            (imported) =>
              BoundariesFinding.cases.DrizzleOutside.make({ where: repo.relative(file, repo.root), imported })
          )
        )
      ),
    { concurrency: 1 }
  )
  const rootManifestFile = repo.join(repo.root, "package.json")
  const rootManifestText = yield* repo.text(rootManifestFile)
  const rootAliases = (yield* repo.json(ImportsMap)(rootManifestFile)).imports
  const rootDeclared = R.keys(R.union(root.dependencies, root.devDependencies, (_, next) => next))
  const fromRootManifest = A.flatten([
    A.map(
      A.filter(rootDeclared, (dependency) => O.contains(scratchName, dependency)),
      (dependency) => BoundariesFinding.cases.DeclaresScratchpad.make({ name: "the root's package.json", dependency })
    ),
    A.map(
      A.appendAll(
        A.filter(rootDeclared, (dependency) => A.contains(drizzlePackages, dependency)),
        A.filterMap(targetsOf(rootAliases), Filter.fromPredicateOption(drizzleNamed))
      ),
      (dependency) => BoundariesFinding.cases.DeclaresDrizzle.make({ name: "the root's package.json", dependency })
    ),
    mappedInto(rootManifestFile, rootManifestText)
  ])
  const perWorkspace = yield* Effect.forEach(
    workspaces,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<ReadonlyArray<BoundariesFinding>, RepoError> {
      // A workspace with no name is named by its folder, never as "undefined".
      const name = O.getOrElse(workspace.manifest.name, () => repo.relative(workspace.dir, repo.root))
      // A word the table does not know is refused once, on this workspace's own line. Nothing is asked of its row
      // here, and no row is asked against it elsewhere: an import of it is not refused a second time.
      const known = kindOf(workspace)
      const kind = Result.getSuccess(known)
      const fromKind = Result.match(known, {
        onFailure: (unknown) => A.of(unknownFinding(unknown, name)),
        onSuccess: () => A.empty<BoundariesFinding>()
      })
      const kindIn = (other: string): O.Option<WorkspaceKind> =>
        O.flatMap(R.get(byName, other), (found) => Result.getSuccess(kindOf(found)))
      const may = (other: string): boolean =>
        !O.exists(
          O.all([kind, kindIn(other)]),
          ([from, to]) => !allowedDependency({ from, to, caller: name, target: other })
        )
      // What its code may import (dependencies and peerDependencies), and what its tests may import besides
      // (devDependencies).
      const forCode = R.keys(
        R.union(workspace.manifest.dependencies, workspace.manifest.peerDependencies, (_, next) => next)
      )
      const forTests = A.appendAll(forCode, R.keys({ ...workspace.manifest.devDependencies }))
      const declared = A.filter(forTests, (dependency) => R.has(byName, dependency))
      // The stack test's exception (`localStackEntry`): an infra package, declared by an app for its tests only.
      const isInfra = (other: string): boolean =>
        O.exists(kindIn(other), (found) => FamilyName.is.infra(WorkspaceKind.familyOf(found)))
      const forStackTest = (dependency: string): boolean =>
        O.exists(kind, WorkspaceKind.guards.App) && isInfra(dependency) && !A.contains(forCode, dependency)
      // The model Worker's exception (`workerEntry`): the one app it names, declared by an infra package.
      const forStack = (dependency: string): boolean =>
        O.exists(kind, (own) => FamilyName.is.infra(WorkspaceKind.familyOf(own))) &&
        dependency === modelApp &&
        O.exists(kindIn(dependency), WorkspaceKind.guards.App)
      // The file an entry of a context's package names, through its `exports`. An entry written as conditions names no
      // one file.
      const contextTarget = ({
        imported,
        specifier
      }: {
        readonly imported: string
        readonly specifier: string
      }): O.Option<string> =>
        R.get(byName, imported).pipe(
          O.filter((other) => kindOf(other).pipe(Result.getSuccess, O.exists(WorkspaceKind.guards.Context))),
          O.flatMap((other) =>
            resolveExport({
              exports: { ...other.manifest.exports },
              subpath: `.${Str.slice(Str.length(imported))(specifier)}`
            })
          ),
          O.filter(P.isString)
        )
      const driver = name === "@beep/pglite"
      const local = name === "@inventory/catalog-local"
      const storage = local || driver
      const policy = driver ? driverPolicy : catalogPolicy
      const runtime = A.appendAll(policy.publicImports, policy.runtime)
      const forbiddenDependency = (dependency: string): boolean =>
        storage
          ? !A.contains(runtime, dependency) &&
            (A.contains(forCode, dependency) ||
              (!(driver && dependency === "@effect/platform-node") &&
                !A.contains(["vitest", "@effect/vitest", "@types/node"], dependency)))
          : A.contains(enginePackages, dependency)
      // Drizzle's rule (`drizzlePackages`): where in this workspace a file may import it, and what it may declare.
      const drizzleMayDeclare =
        storage ||
        A.contains(drizzleDrivers, name) ||
        O.exists(kind, (own) => isHost(own) || WorkspaceKind.guards.App(own))
      const drizzleHere = (file: string): boolean =>
        A.contains(drizzleDrivers, name) ||
        O.exists(kind, isHost) ||
        (O.exists(kind, WorkspaceKind.guards.App) &&
          (drizzleInApp(repo.relative(file, workspace.dir)) ||
            A.some(drizzleAppPlaces, (place) => Str.startsWith(place)(repo.relative(file, repo.root)))))
      // A `#` alias names what its package.json's `imports` maps it to, a condition's target included.
      const manifestFile = repo.join(workspace.dir, "package.json")
      const aliases = (yield* repo.json(ImportsMap)(manifestFile)).imports
      // What a specifier names: itself, and through a `#` alias each of its targets.
      const namedBy = (specifier: string): ReadonlyArray<string> =>
        A.prepend(
          Str.startsWith("#")(specifier)
            ? O.match(resolveExport({ exports: aliases, subpath: specifier }), {
                onNone: () => A.empty<string>(),
                onSome: targetsOf
              })
            : A.empty<string>(),
          specifier
        )
      // The app's server side (`hostAppPlaces`): where it may import a host and a driver's server half.
      const serverSideHere = (file: string): boolean =>
        drizzleInApp(repo.relative(file, workspace.dir)) ||
        A.some(hostAppPlaces, (place) => Str.startsWith(place)(repo.relative(file, repo.root)))
      const testImport = ({ relative, entry, imported }: StorageImport): boolean => {
        if (relative === "vitest.config.ts") return entry === "vitest/config"
        if (!Str.startsWith("test/")(relative)) return false
        if (entry === "@effect/platform-node/NodeFileSystem") return driver && relative === "test/Database.test.ts"
        return A.contains(policy.testEntries, entry) || A.contains(["vitest", "@effect/vitest"], imported)
      }
      const storageImport = (input: StorageImport): boolean => {
        if (testImport(input) || publicStorageImport({ ...input, policy })) return true
        if (input.reexport || (local && browserModule(input.relative))) return false
        return A.contains(policy.privateEntries, input.entry)
      }
      const app = O.exists(kind, WorkspaceKind.guards.App)
      const facadeImport = ({
        file,
        entry,
        reexport
      }: {
        readonly file: string
        readonly entry: string
        readonly reexport: boolean
      }): boolean => {
        // Only the journey may decode the worker's real replies from the CLI.
        if (
          name === "@inventory/app" &&
          repo.relative(file, workspace.dir) === "cli/src/commands/Journey/OfflineProbe.task.ts"
        )
          return entry === "@inventory/catalog-local/Draft" && !reexport
        if (!A.contains(facadeEntries, entry)) return false
        return name === "@inventory/catalog-web" || (app && !serverSideHere(file))
      }
      const outsideStorage = ({
        file,
        entry,
        imported
      }: {
        readonly file: string
        readonly entry: string
        readonly imported: string
      }): boolean => {
        if (imported === "@beep/pglite" || A.contains(enginePackages, imported)) return false
        return !sqlEntry(entry) || drizzleHere(file) || (app && serverSideHere(file))
      }
      const closedPath = ({ relative, entry }: { readonly relative: string; readonly entry: string }): boolean => {
        if (local && browserModule(relative) && Str.startsWith(".")(entry))
          return entry !== "./internal/identity.ts" && !browserModule(entry)
        return storage && Str.startsWith("node:")(entry)
      }
      const closedEntry = ({
        file,
        entry,
        reexport
      }: {
        readonly file: string
        readonly entry: string
        readonly reexport: boolean
      }): boolean => {
        const relative = repo.relative(file, workspace.dir)
        const dependency = packageNameOf(entry)
        if (O.isNone(dependency)) return closedPath({ relative, entry })
        const imported = dependency.value
        if (storage) return !storageImport({ relative, entry, imported, reexport })
        if (imported === "@inventory/catalog-local") return !facadeImport({ file, entry, reexport })
        return !outsideStorage({ file, entry, imported })
      }
      // The app's browser code imports no host, and of a Drizzle driver only its browser half.
      const browserFindings = ({
        file,
        reexport,
        specifier
      }: {
        readonly file: string
        readonly specifier: string
        readonly reexport: boolean
      }): ReadonlyArray<BoundariesFinding> => {
        const refused = A.findFirst(namedBy(specifier), (entry) => closedEntry({ file, entry, reexport }))
        if (O.isSome(refused))
          return A.of(
            BoundariesFinding.cases.ImportedAgainstRow.make({
              where: repo.relative(file, repo.root),
              imported: refused.value
            })
          )
        if (!O.exists(kind, WorkspaceKind.guards.App) || serverSideHere(file)) return A.empty<BoundariesFinding>()
        const where = repo.relative(file, repo.root)
        return A.dedupeWith(
          A.flatMap(namedBy(specifier), (named) =>
            O.match(packageNameOf(named), {
              onNone: () => A.empty<BoundariesFinding>(),
              onSome: (imported) =>
                O.exists(kindIn(imported), isHost)
                  ? A.of(BoundariesFinding.cases.HostOutside.make({ where, specifier: named }))
                  : A.contains(drizzleDrivers, imported) && !A.contains(webDriverEntries, named)
                    ? A.of(BoundariesFinding.cases.BrowserServerHalf.make({ where, specifier: named }))
                    : A.empty<BoundariesFinding>()
            })
          ),
          (a, b) => BoundariesFinding.boundariesSentence(a).text === BoundariesFinding.boundariesSentence(b).text
        )
      }
      const drizzleFindings = ({
        file,
        specifier
      }: {
        readonly file: string
        readonly specifier: string
      }): ReadonlyArray<BoundariesFinding> =>
        storage || drizzleHere(file)
          ? A.empty<BoundariesFinding>()
          : A.map(A.dedupe(A.filterMap(namedBy(specifier), Filter.fromPredicateOption(drizzleNamed))), (imported) =>
              BoundariesFinding.cases.DrizzleOutside.make({ where: repo.relative(file, repo.root), imported })
            )
      // The app's browser code loads no table either: a host's `.table.ts` or `.relations.ts` brings sqlite-core.
      const tableOutside = ({
        file,
        imported,
        specifier,
        where
      }: {
        readonly file: string
        readonly imported: string
        readonly specifier: string
        readonly where: string
      }): O.Option<BoundariesFinding> =>
        O.exists(kind, WorkspaceKind.guards.App) && O.exists(kindIn(imported), isHost) && !drizzleHere(file)
          ? contextTarget({ imported, specifier }).pipe(
              O.flatMap(endingOf),
              O.filter((ending) => ending === tablesOnly || ending === "relations"),
              O.map((ending) => BoundariesFinding.cases.TableOutside.make({ where, specifier, ending }))
            )
          : O.none()
      // A web package takes only a Drizzle driver's browser half.
      const serverHalf = ({
        imported,
        specifier,
        where
      }: {
        readonly imported: string
        readonly specifier: string
        readonly where: string
      }): O.Option<BoundariesFinding> =>
        O.exists(kind, (own) => WorkspaceKind.guards.Context(own) && ContextLayer.is.web(own.layer)) &&
        A.contains(drizzleDrivers, imported) &&
        !A.contains(webDriverEntries, specifier)
          ? O.some(BoundariesFinding.cases.DriverServerHalf.make({ where, specifier }))
          : O.none()
      // A `.table.ts` re-exports only a `.table.ts`: by a path, or by an entry of a context's package that names one.
      const tableReexport = ({
        file,
        specifier,
        where
      }: {
        readonly file: string
        readonly specifier: string
        readonly where: string
      }): ReadonlyArray<BoundariesFinding> => {
        if (!O.contains(endingOf(file), tablesOnly)) return A.empty<BoundariesFinding>()
        const table = Str.startsWith(".")(specifier)
          ? O.contains(endingOf(specifier), tablesOnly)
          : O.exists(packageNameOf(specifier), (imported) =>
              O.exists(contextTarget({ imported, specifier }), (target) => O.contains(endingOf(target), tablesOnly))
            )
        return table
          ? A.empty<BoundariesFinding>()
          : A.of(BoundariesFinding.cases.TableReexport.make({ where, specifier }))
      }
      // The tables' exception (`tablesOnly`): another context's host, read for its `.table.ts` files alone.
      const fromForeignHost = (imported: string): boolean =>
        O.exists(kind, isHost) && O.exists(kindIn(imported), isHost)
      const tableOnly = ({
        imported,
        specifier,
        where
      }: {
        readonly imported: string
        readonly specifier: string
        readonly where: string
      }): ReadonlyArray<BoundariesFinding> =>
        O.exists(contextTarget({ imported, specifier }), (target) => O.contains(endingOf(target), tablesOnly))
          ? A.empty<BoundariesFinding>()
          : A.of(BoundariesFinding.cases.ForeignHostFile.make({ where, specifier }))
      // The registry's question, of an import the row allows: what kind of file the entry names in a context's
      // package, and whether this workspace is one the kind is for.
      const closedKind = ({
        imported,
        specifier,
        where
      }: {
        readonly imported: string
        readonly specifier: string
        readonly where: string
      }): ReadonlyArray<BoundariesFinding> =>
        O.all({
          from: O.flatMap(kind, WorkspaceKind.importerOf),
          target: contextTarget({ imported, specifier })
        }).pipe(
          O.flatMap(({ from, target }) =>
            O.map(closedTo({ from, target }), ({ ending, importedBy }) =>
              BoundariesFinding.cases.ClosedKind.make({ where, specifier, ending, from, importedBy })
            )
          ),
          O.toArray
        )
      const storageDeclarations = A.map(A.filter(forTests, forbiddenDependency), (dependency) =>
        BoundariesFinding.cases.DeclaredAgainstRow.make({ name, dependency })
      )
      const storageExports = A.flatMap(R.toEntries({ ...workspace.manifest.exports }), ([key, target]) =>
        !storage || O.exists(R.get(policy.exports, key), (expected) => expected === target)
          ? A.empty<BoundariesFinding>()
          : A.of(BoundariesFinding.cases.DeclaredAgainstRow.make({ name, dependency: key }))
      )
      const fromManifest = A.appendAll(
        A.flatMap(declared, (dependency) =>
          may(dependency) || forStackTest(dependency) || forStack(dependency)
            ? A.empty<BoundariesFinding>()
            : A.of(BoundariesFinding.cases.DeclaredAgainstRow.make({ name, dependency }))
        ),
        A.appendAll(
          A.map(
            A.filter(forTests, (dependency) => O.contains(scratchName, dependency)),
            (dependency) => BoundariesFinding.cases.DeclaresScratchpad.make({ name, dependency })
          ),
          drizzleMayDeclare
            ? A.empty<BoundariesFinding>()
            : A.map(
                A.appendAll(
                  A.filter(forTests, (dependency) => A.contains(drizzlePackages, dependency)),
                  A.filterMap(targetsOf(aliases), Filter.fromPredicateOption(drizzleNamed))
                ),
                (dependency) => BoundariesFinding.cases.DeclaresDrizzle.make({ name, dependency })
              )
        )
      )
      const inSrc = yield* sources(repo.join(workspace.dir, "src"))
      const inTest = yield* sources(repo.join(workspace.dir, "test"))
      const underSrc = yield* repo.files(repo.join(workspace.dir, "src"))
      const underTest = yield* Effect.map(
        repo.files(repo.join(workspace.dir, "test")),
        A.filter(P.not(isWrittenExample))
      )
      // Read for the scratchpad's rule and Drizzle's: every other code file of the package, in its scripts, at its
      // root, in any other folder it keeps (but `unread`), and a script file among its src and test.
      const atRoot = yield* repo.entries(workspace.dir)
      const otherFolders = A.filter(
        atRoot,
        (entry) => entry.directory && !unread(entry.name) && entry.name !== "src" && entry.name !== "test"
      )
      const underOthers = yield* Effect.forEach(otherFolders, (entry) => repo.files(entry.path), { concurrency: 1 })
      const codeBeside = (file: string): boolean =>
        !Str.includes("/node_modules/")(file) && BesideCodeFile.is(file) && !ModuleFile.is(file)
      const beside = A.flatten([
        A.filter(A.flatten(underOthers), (file) => !Str.includes("/node_modules/")(file) && BesideCodeFile.is(file)),
        A.map(
          A.filter(atRoot, (entry) => !entry.directory && BesideCodeFile.is(entry.name)),
          (entry) => entry.path
        ),
        A.filter(A.appendAll(underSrc, underTest), codeBeside)
      ])
      const stylesheets = A.filter(
        A.appendAll(
          underSrc,
          A.map(atRoot, (entry) => entry.path)
        ),
        (file) => !Str.includes("/node_modules/")(file) && Str.endsWith(".css")(file)
      )
      // Drizzle's rule reads them too: a build's configuration or a script is no place for a table either, but an
      // app's drizzle.config.ts.
      const fromBeside = yield* Effect.forEach(
        A.appendAll(beside, stylesheets),
        (file) =>
          Effect.map(repo.text(file), (text) =>
            A.appendAll(
              reaching(file, text),
              Str.endsWith(".css")(file)
                ? A.empty<BoundariesFinding>()
                : A.flatMap(readWrittenImports({ file, source: text }), ({ specifier, reexport }) =>
                    A.appendAll(drizzleFindings({ file, specifier }), browserFindings({ file, specifier, reexport }))
                  )
            )
          ),
        { concurrency: 1 }
      )
      const manifestText = yield* repo.text(manifestFile)
      const fromImportsMap = mappedInto(manifestFile, manifestText)
      const fromExports = kind.pipe(
        O.flatMap(contextLayerOf),
        O.match({
          onNone: () => A.empty<BoundariesFinding>(),
          onSome: (layer) =>
            keysAgainstKinds({
              where: repo.relative(manifestFile, repo.root),
              layer,
              exports: { ...workspace.manifest.exports }
            })
        })
      )
      // What the source and the tests declare for the whole program: one program type-checks the two together, so a
      // test declares no global and no module by name, and a pattern only a test declares types no import of src.
      const testDir = repo.join(workspace.dir, "test")
      const intoTests: {
        (path: string): (from: string) => boolean
        (from: string, path: string): boolean
      } = dual(2, (from: string, path: string): boolean => {
        const reached = repo.resolve(repo.dirname(from), path)
        return reached === testDir || Str.startsWith(`${testDir}/`)(reached)
      })
      const declaredBy = (files: ReadonlyArray<string>) =>
        Effect.forEach(
          files,
          (file) =>
            Effect.map(repo.text(file), (text) => ({
              file,
              where: repo.relative(file, repo.root),
              declarations: readDeclarations({ file, source: text })
            })),
          { concurrency: 1 }
        )
      const srcDeclared = yield* declaredBy(inSrc)
      const testDeclared = yield* declaredBy(inTest)
      const srcPatterns = A.flatMap(srcDeclared, ({ declarations }) => declarations.modules)
      const testPatterns = A.flatMap(testDeclared, ({ where, declarations }) =>
        A.map(A.filter(declarations.modules, Str.includes("*")), (pattern) => ({ pattern, declaredIn: where }))
      )
      const fromTestDeclarations = A.flatMap(testDeclared, ({ where, declarations }) =>
        A.appendAll(
          declarations.global ? A.of(BoundariesFinding.cases.TestGlobal.make({ where })) : A.empty<BoundariesFinding>(),
          A.map(A.filter(declarations.modules, P.not(Str.includes("*"))), (module) =>
            BoundariesFinding.cases.TestAugments.make({ where, module })
          )
        )
      )
      const fromReferences = A.flatMap(srcDeclared, ({ file, where, declarations }) =>
        A.map(
          A.filter(declarations.references, (path) => intoTests(file, path)),
          (specifier) => BoundariesFinding.cases.IntoTests.make({ where, specifier })
        )
      )
      // An import of src that only a test's `declare module` pattern types, unless src declares a pattern for it too.
      const patternOnly: {
        (specifier: string): (where: string) => ReadonlyArray<BoundariesFinding>
        (where: string, specifier: string): ReadonlyArray<BoundariesFinding>
      } = dual(2, (where: string, specifier: string): ReadonlyArray<BoundariesFinding> =>
        A.some(srcPatterns, (pattern) => answeredBy(specifier, pattern))
          ? A.empty<BoundariesFinding>()
          : A.map(
              A.filter(testPatterns, ({ pattern }) => answeredBy(specifier, pattern)),
              ({ pattern, declaredIn }) =>
                BoundariesFinding.cases.TestPatternOnly.make({ where, specifier, pattern, declaredIn })
            )
      )
      const fromFiles = yield* Effect.forEach(
        A.appendAll(
          A.map(inSrc, (file) => ({ file, code: true })),
          A.map(inTest, (file) => ({ file, code: false }))
        ),
        ({ code, file }) =>
          repo.text(file).pipe(
            Effect.map((text) => {
              const where = repo.relative(file, repo.root)
              // A third-party package this file may import: the code takes what it and the root declare to run with,
              // a test takes what either declares for the tests too.
              const thirdParty = code ? A.appendAll(rootForCode, forCode) : A.appendAll(rootForTests, forTests)
              // Declared only for the tests: a test may import it, the code may not.
              const testOnly = (imported: string): boolean => code && !A.contains(forCode, imported)
              const testOnlyFinding = (imported: string) =>
                A.of(BoundariesFinding.cases.TestOnly.make({ where, imported, name }))
              // What a path alone breaks: into the scratchpad, into an app from outside one, or into another
              // workspace. A file no package owns (the root's config, docs/, explorations/) has no name to be
              // imported by, and keeps its path (decision "import organization, round seven").
              const pathFinding = (specifier: string): O.Option<BoundariesFinding> => {
                if (intoScratchpad(file, specifier)) {
                  return O.some(BoundariesFinding.cases.IntoScratchpad.make({ where, specifier }))
                }
                return Str.startsWith(".")(specifier) ? relativeFinding(specifier) : O.none()
              }
              /** What a relative path breaks: into an app from outside one, out of its package, or into the tests. */
              const relativeFinding = (specifier: string): O.Option<BoundariesFinding> => {
                if (!O.exists(kind, WorkspaceKind.guards.App) && Str.includes("apps/")(specifier)) {
                  return O.some(BoundariesFinding.cases.IntoApps.make({ where, specifier }))
                }
                const reached = O.flatMap(relativePathOf(specifier), (path) =>
                  ownerOf(repo.resolve(repo.dirname(file), path))
                )
                if (O.isSome(reached) && reached.value !== workspace.dir) {
                  return O.some(BoundariesFinding.cases.OutOfPackage.make({ where, specifier }))
                }
                return code && O.exists(relativePathOf(specifier), (path) => intoTests(file, path))
                  ? O.some(BoundariesFinding.cases.IntoTests.make({ where, specifier }))
                  : O.none()
              }
              const globbed = A.map(
                A.filter(named(file, text), (specifier) => intoScratchpad(file, specifier)),
                (specifier) => BoundariesFinding.cases.IntoScratchpad.make({ where, specifier })
              )
              const thirdPartyFindings = (imported: string): ReadonlyArray<BoundariesFinding> => {
                if (A.contains(thirdParty, imported)) return A.empty<BoundariesFinding>()
                return A.contains(forTests, imported)
                  ? testOnlyFinding(imported)
                  : A.of(BoundariesFinding.cases.UndeclaredThirdParty.make({ where, imported, name }))
              }
              type PackageImport = { readonly imported: string; readonly specifier: string; readonly typeOnly: boolean }

              // An app test may load the local stack. The stack's code may load the Worker's entry.
              const stackEntryAllowed = ({ imported, specifier }: PackageImport): boolean =>
                code
                  ? forStack(imported) && specifier === `${imported}/${workerEntry}`
                  : forStackTest(imported) && specifier === `${imported}/${localStackEntry}`

              // Once the row permits this dependency, the entry itself must be open to the importing file.
              const entryFindings = ({
                imported,
                specifier,
                typeOnly
              }: PackageImport): ReadonlyArray<BoundariesFinding> => {
                const entry = { where, imported, specifier }
                const table = tableOutside({ file, ...entry })
                if (O.isSome(table)) return A.of(table.value)
                const half = serverHalf(entry)
                if (O.isSome(half)) return A.of(half.value)
                if (fromForeignHost(imported)) return tableOnly(entry)
                return code && !typeOnly ? closedKind(entry) : A.empty<BoundariesFinding>()
              }
              const workspaceFindings = (entry: PackageImport): ReadonlyArray<BoundariesFinding> => {
                const { imported } = entry
                if (!A.contains(declared, imported)) {
                  return A.of(BoundariesFinding.cases.Undeclared.make({ where, imported, name }))
                }
                // A worker declared only for tests is unavailable to source, even through the stack exception.
                if (testOnly(imported)) return testOnlyFinding(imported)
                if (stackEntryAllowed(entry)) return A.empty<BoundariesFinding>()
                if (!may(imported)) return A.of(BoundariesFinding.cases.ImportedAgainstRow.make({ where, imported }))
                return entryFindings(entry)
              }
              const ofImport = ({ specifier, typeOnly, reexport }: WrittenImport): ReadonlyArray<BoundariesFinding> => {
                const byPath = pathFinding(specifier)
                if (O.isSome(byPath)) return A.of(byPath.value)
                const drizzle = drizzleFindings({ file, specifier })
                if (A.isReadonlyArrayNonEmpty(drizzle)) return drizzle
                const browser = browserFindings({ file, specifier, reexport })
                if (A.isReadonlyArrayNonEmpty(browser)) return browser
                const packageNamed = packageNameOf(specifier)
                if (O.isNone(packageNamed) || packageNamed.value === name) return A.empty<BoundariesFinding>()
                const imported = packageNamed.value
                return R.has(byName, imported)
                  ? workspaceFindings({ imported, specifier, typeOnly })
                  : thirdPartyFindings(imported)
              }
              return A.appendAll(
                globbed,
                A.flatMap(readWrittenImports({ file, source: text }), (written) => {
                  const { specifier, reexport } = written
                  const handedOn = reexport ? tableReexport({ file, specifier, where }) : A.empty<BoundariesFinding>()
                  const onlyByTests = code ? patternOnly(where, specifier) : A.empty<BoundariesFinding>()
                  return A.flatten([handedOn, onlyByTests, ofImport(written)])
                })
              )
            })
          ),
        { concurrency: 1 }
      )
      return A.flatten([
        fromKind,
        storageDeclarations,
        storageExports,
        fromManifest,
        fromExports,
        fromTestDeclarations,
        fromReferences,
        A.flatten(fromFiles),
        A.flatten(fromBeside),
        fromImportsMap
      ])
    }),
    { concurrency: 1 }
  )
  // One line per problem, as the person reads it: the same import twice in a file is said once.
  const problems = A.dedupeWith(
    A.flatten([fromRootManifest, A.flatten(fromRootFiles), A.flatten(perWorkspace)]),
    (a, b) => BoundariesFinding.boundariesSentence(a).text === BoundariesFinding.boundariesSentence(b).text
  )
  return A.isArrayNonEmpty(problems)
    ? A.prepend<BoundariesFinding, BoundariesFinding>(problems, BoundariesFinding.cases.Refused.make({}))
    : A.of<BoundariesFinding>(BoundariesFinding.cases.Held.make({ workspaces: workspaces.length }))
})
