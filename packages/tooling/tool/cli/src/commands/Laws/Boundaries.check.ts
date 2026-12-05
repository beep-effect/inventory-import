/**
 * Which package may import which (BRIEF-contexts.md, "The dependency direction"), held to account. bun hoists one
 * `node_modules`, so an import of a workspace package the importer never declared still resolves; this rule reads
 * every workspace's `package.json` (`beep.family`, and for a context package `beep.context` and `beep.layer`) and
 * every import specifier under its `src` and `test`, and fails on:
 *
 * **Details**
 *
 * - a workspace package imported but not declared: from `src`, in dependencies or peerDependencies; from `test`,
 *   in devDependencies too;
 * - a declared or imported workspace package the importer's row does not allow;
 * - a path into `apps/` from a package;
 * - a relative path into another workspace (`docs/standards/imports.md`, IM-6): what another package offers comes
 *   through its exports, by its name. A file no workspace owns (the root's configuration, `docs/`, `explorations/`)
 *   has no name to be imported by and keeps its path;
 * - a third-party package imported but not declared by the importer (or, for what every workspace is run with, by
 *   the root: its dependencies for `src`, its devDependencies for `test` only): hoisting would let a package reach any
 *   hook or store another one installed, under its hoisted name, past the lint that refuses them by the names it
 *   knows. The root's devDependencies are its tools (the type-checker, the linter, turbo): `src` that imports one is
 *   refused like any other undeclared package;
 * - a package imported from `src` that the importer declares only in devDependencies: what it declares for its tests
 *   is not there for its code (`@tanstack/store`, kept for one test of the review package, once came back into its
 *   `src` this way and passed).
 *
 * And nothing reaches the scratchpad (`scratchpad/`): neither the root's
 * package.json nor a workspace's declares its package or maps a `#` import into it, and no file imports it, by its
 * name, by a path into its folder or by an alias that climbs into it (`@/../../scratchpad/...`), nor pulls it in
 * through `import.meta.glob` or a stylesheet's `@import` or `@source`. For this one rule a workspace's `scripts`
 * folder, the files at its root (a build's configuration), its stylesheets and the files at the repository's root
 * (`alchemy.run.ts`, what a deploy runs) are read too. A path written some other way, built at run time, is not seen.
 * The scratchpad imports every package; if a package could import it back, an experiment would be part of the app.
 *
 * And a file of a context's package is loaded only by who its kind is for. The row above says a screen may import its
 * context's domain; the registry of kinds (`Kinds.schema.ts`) says which files of it. Each import of a context's
 * package from the `src` of another context package or of an app is resolved through that package's `exports` to a
 * file, by the key as written or by a pattern key as node reads one (`resolveExport`), and the file's ending names its
 * kind: a port, a handler, an in-memory twin, a policy or a saga is never loaded by a screen. `import type` loads
 * nothing and is not asked, nor is a test, nor an entry whose file has no ending the registry knows (`laws block-files`
 * refuses that file where it sits).
 *
 * A host may declare another context's host and import from it the entries whose file is a `.table.ts`, and nothing
 * else of it, a type and a test's import included, so a foreign key across contexts is typed (`tablesOnly`: tables live
 * in each context's host). A `.table.ts`
 * re-exports nothing but another `.table.ts`, so the exception hands on nothing else of its host.
 *
 * And Drizzle stays where the tables and their driver are (`drizzlePackages`, `drizzleEntries`; out of contract,
 * domain, kernel and web): `drizzle-orm`, `drizzle-kit` and Better
 * Auth's Drizzle adapter are declared, or mapped by a package.json's `imports`, only by `@beep/d1`,
 * `@beep/better-auth`, a host and an app, never by the root; they and the entries that load them
 * (`better-auth/adapters/drizzle`, `@alchemy.run/better-auth/Drizzle`) are imported, a type and a `#` alias included,
 * only in those two drivers, a host, an app's `src/server/` and `cli/`, its `drizzle.config.ts`, and two places named
 * on their own, Drizzle is allowed in the app's server tests and the model Worker (`drizzleAppPlaces`:
 * `apps/inventory/test/server/` and `apps/model/src/`). Every other code file of a workspace (any folder but
 * `node_modules`, a hidden one, `dist` and `coverage`) and of the repository's root is refused with what to write
 * instead. The app loads a host's `.table.ts` or `.relations.ts` only where it may import Drizzle, and a web package
 * imports only a driver's browser half of those two drivers (`webDriverEntries`). What a file loads through another
 * file of its own package is not followed: the law reads what each file writes. So the app imports a host, any entry
 * and a type included, only on its server side (`hostAppPlaces`: its `src/server/`, `cli/` and `drizzle.config.ts`,
 * `apps/inventory/test/server/` and all of `apps/model/`), and its browser code, the rest of it, imports only a
 * driver's browser half too.
 *
 * Every form of import is read: `import`, `export … from`, `import x = require(…)`, `require(…)` and `import(…)`.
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
          `  ${where} imports ${imported}: Drizzle is imported only in @beep/d1, @beep/better-auth, a host, an app's src/server/ and cli/, its drizzle.config.ts, apps/inventory/test/server/ and apps/model/src/ (docs/standards/tables.md, TB-4). Here a stored row is its row schema, an Effect Schema; its table goes in its context's host, as <Name>.table.ts`
        ),
      DeclaresDrizzle: ({ name, dependency }) =>
        err(
          `  ${name} declares ${dependency}: only @beep/d1, @beep/better-auth, a host and an app declare Drizzle (docs/standards/tables.md, TB-4). Take it out, and name a stored row by its row schema, an Effect Schema`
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
          `  ${where} imports ${specifier}: a web package imports only a driver's browser half (${A.join(webDriverEntries, ", ")}), since the rest of @beep/d1 and @beep/better-auth runs on Drizzle (docs/standards/tables.md, TB-4)`
        ),
      HostOutside: ({ where, specifier }) =>
        err(
          `  ${where} imports ${specifier}, an entry of a host, which loads Drizzle: the app imports a host, a type included, only on its server side, ${serverSide} (docs/standards/tables.md, TB-4). Move this file there, or reach the context through its contract, its domain or its web package`
        ),
      BrowserServerHalf: ({ where, specifier }) =>
        err(
          `  ${where} imports ${specifier}: the app's browser code, outside its server side (${serverSide}), imports only a driver's browser half (${A.join(webDriverEntries, ", ")}), since the rest of @beep/d1 and @beep/better-auth runs on Drizzle (docs/standards/tables.md, TB-4). Move this file to the server side, or in the browser write one of the browser half's entries`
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
  statement.type === "TSModuleDeclaration" && O.isSome(O.flatMap(child(statement, "id"), stringValueOf))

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
  const [before = "", after] = Str.split("*")(declared)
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
 * What a workspace is, for the table: an app, a layer of a context (with the context it belongs to), a package of the
 * design system (with its layer when it names one), or a package of one of the plain families.
 *
 * @category schemas
 */
const WorkspaceKind = S.TaggedUnion({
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

/** The decoded value of `WorkspaceKind`. */
type WorkspaceKind = typeof WorkspaceKind.Type

/** The encoded value of `WorkspaceKind` and of each member, written out. */
declare namespace WorkspaceKind {
  export type Context = Extract<WorkspaceKind, { readonly _tag: "Context" }>
  export namespace App {
    export interface Encoded {
      readonly _tag: "App"
    }
  }
  export namespace Context {
    export interface Encoded {
      readonly _tag: "Context"
      readonly context: O.Option<string>
      readonly layer: ContextLayer.Encoded
    }
  }
  export namespace UiSystem {
    export interface Encoded {
      readonly _tag: "UiSystem"
      readonly layer: O.Option<UiSystemLayer.Encoded>
    }
  }
  export namespace Plain {
    export interface Encoded {
      readonly _tag: "Plain"
      readonly family: Exclude<FamilyName.Encoded, "app" | "context" | "ui-system">
    }
  }
  export type Encoded = App.Encoded | Context.Encoded | UiSystem.Encoded | Plain.Encoded
}

/** The layer of a context a kind is, when it is a context's package. */
const contextLayerOf = (kind: WorkspaceKind): O.Option<ContextLayer> =>
  WorkspaceKind.guards.Context(kind) ? O.some(kind.layer) : O.none()

/** Why a workspace's `beep` block is not one the table knows: its family, or its layer for that family. */
type Unknown = Data.TaggedEnum<{
  readonly Family: { readonly word: O.Option<string> }
  readonly Layer: {
    readonly family: FamilyName
    readonly word: O.Option<string>
    readonly accepted: ReadonlyArray<string>
  }
}>
const Unknown = Data.taggedEnum<Unknown>()

/**
 * What a workspace is, for the table: an app by its folder, or what its `beep` block says. A family the table does not
 * know, a layer its family does not take, or a context's package with no layer is refused, each with the words that
 * would do (part 12 of step 7, the orchestrator's choice of 2026-12-01).
 */
const kindOf = (workspace: Workspace): Result.Result<WorkspaceKind, Unknown> => {
  if (Str.includes("/apps/")(workspace.dir)) return Result.succeed(WorkspaceKind.cases.App.make({}))
  const family = O.flatMap(workspace.manifest.beep, (block) => block.family)
  const context = O.flatMap(workspace.manifest.beep, (block) => block.context)
  const layer = O.flatMap(workspace.manifest.beep, (block) => block.layer)
  // None of the plain families takes a layer: one named is refused.
  const plainOf = (named: PlainFamily): Result.Result<WorkspaceKind, Unknown> =>
    O.isSome(layer)
      ? Result.fail(Unknown.Layer({ family: named, word: layer, accepted: [] }))
      : Result.succeed(WorkspaceKind.cases.Plain.make({ family: named }))
  return O.match(O.filter(family, FamilyName.is), {
    onNone: () => Result.fail(Unknown.Family({ word: family })),
    onSome: (named) =>
      FamilyName.match(named, {
        app: () => Result.succeed(WorkspaceKind.cases.App.make({})),
        context: () =>
          O.match(O.filter(layer, ContextLayer.is), {
            onNone: () => Result.fail(Unknown.Layer({ family: named, word: layer, accepted: ContextLayer.literals })),
            onSome: (contextLayer) => Result.succeed(WorkspaceKind.cases.Context.make({ context, layer: contextLayer }))
          }),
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
 * Api live: one model asks another only through its Api (the library's "Several models",
 * `@alchemy.run/domain/skills/alchemy-domain/references/layout.md`), and the Layer that joins two models lives in the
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
    web: () =>
      ownLayerIs(["contract", "domain"]) ||
      FamilyName.is["ui-system"](to) ||
      FamilyName.is["web-kit"](to) ||
      // A driver's browser half (Better Auth's client as Effects, `@beep/better-auth/Client`): Benjamin, 2026-11-26.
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

/**
 * The one exception to "nothing depends on infra" (Benjamin, 2026-11-26; goals/alchemy-uptake, step 4): the app's
 * stack test deploys the stack of `bun run beep infra dev` on Alchemy's local providers, and drives it with the app's
 * own API client and upload helpers. So an app may declare an infra package in its devDependencies, never in its
 * dependencies, and a file under the app's `test` folder may import that package's `InventoryDev` entry and no other.
 * Its `src` still may not: nothing that is deployed imports what deploys it.
 *
 * @category constants
 */
export const localStackEntry = "InventoryDev"

/**
 * The one exception to "an infra package uses the foundation and nothing else", and to "nothing depends on an app"
 * (Benjamin, 2026-11-26: "A second app, apps/model, with one new row in the boundaries law so packages/infra may
 * declare it"): the model's Worker is an Effect-native Alchemy Worker, a class the stack yields to deploy it and to
 * bind it to the site's Worker, so the stack must import it. An infra package may declare that one app (`modelApp`),
 * and a file under its `src` may import that app's `Worker` entry and no other: the rest of the app is still not
 * infra's to read, and no other app is infra's at all, the site's included, whose stack test depends on infra.
 *
 * @category constants
 */
export const workerEntry = "Worker"

/**
 * The one app an infra package may declare: the model's Worker (`workerEntry`).
 *
 * @category constants
 */
export const modelApp = "@inventory/model-app"

/**
 * The one exception to "a host imports no other host" (explorations/ideal-architecture/decisions/
 * 2026-12-03-tables-live-in-each-contexts-host.md): a host may declare another context's host, and import from it the
 * entries whose file is a `.table.ts`, so a foreign key across contexts is typed. Any other entry of that host, a
 * type-only import and a test's included, is refused (`ForeignHostFile`); a `.relations.ts` is not a table.
 *
 * @category constants
 */
export const tablesOnly = "table"

/**
 * The packages of Drizzle, which only `drizzleDrivers`, a host, an app's server, CLI and `drizzle.config.ts`, and
 * `drizzleAppPlaces` import (explorations/ideal-architecture/decisions/2026-12-03-a-law-keeps-drizzle-out-of-contract-domain-kernel-and-web.md):
 * one table imported by a contract would ship sqlite-core to the browser. Better Auth's Drizzle adapter is held with
 * them, since it brings drizzle-orm wherever it is imported.
 *
 * @category constants
 */
export const drizzlePackages: ReadonlyArray<string> = ["drizzle-orm", "drizzle-kit", "@better-auth/drizzle-adapter"]

/**
 * The two drivers that may import Drizzle: the D1 driver, which holds the Drizzle service and its batch bridge, and the
 * Better Auth driver, which runs Better Auth on its Drizzle adapter.
 *
 * @category constants
 */
export const drizzleDrivers: ReadonlyArray<string> = ["@beep/d1", "@beep/better-auth"]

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
  O.orElse(
    O.filter(packageNameOf(specifier), (name) => A.contains(drizzlePackages, name)),
    () => A.findFirst(drizzleEntries, (entry) => specifier === entry || Str.startsWith(`${entry}/`)(specifier))
  )

/**
 * The entries of the two Drizzle drivers a web package may import: the browser half of Better Auth's driver
 * (Benjamin, 2026-11-26). The rest of those drivers is the server's, which runs on Drizzle.
 *
 * @category constants
 */
export const webDriverEntries: ReadonlyArray<string> = ["@beep/better-auth/Client", "@beep/better-auth/ClientSchema"]

/** Every string a target of `exports` or `imports` holds: itself, or each of its conditions'. */
const targetsOf = (target: unknown): ReadonlyArray<string> =>
  P.isString(target)
    ? A.of(target)
    : A.isArray(target)
      ? A.flatMap(target, targetsOf)
      : P.isObject(target)
        ? A.flatMap(R.values(target), targetsOf)
        : A.empty<string>()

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

/** Where in an app Drizzle may be imported, from the app's folder: its server, its CLI, and drizzle-kit's file. */
const drizzleInApp = (path: string): boolean =>
  Str.startsWith("src/server/")(path) || Str.startsWith("cli/")(path) || path === "drizzle.config.ts"

/**
 * The two places of one app each, from the repository's root, where Drizzle and a host's tables may be imported beside
 * an app's server, CLI and `drizzle.config.ts` (Benjamin, by dialog, 2026-12-03:
 * explorations/ideal-architecture/decisions/2026-12-03-drizzle-is-allowed-in-the-apps-server-tests-and-the-model-worker.md):
 * the app's server tests, for step 8's parity test, and the model Worker's source, which has no browser code. No other
 * folder of those apps' tests is one.
 *
 * @category getters
 */
export const drizzleAppPlaces: ReadonlyArray<string> = ["apps/inventory/test/server/", "apps/model/src/"]

/**
 * The app's server side beside its `src/server/`, `cli/` and `drizzle.config.ts`, each place from the repository's
 * root: where the app may import a host, a type included, and any entry of `@beep/d1` and `@beep/better-auth`
 * (Benjamin, by dialog, 2026-12-03:
 * explorations/ideal-architecture/decisions/2026-12-03-the-app-imports-a-host-only-on-its-server-side.md). The app's
 * server tests, and all of the model Worker, which has no browser code. The rest of an app is its browser code: it
 * imports no host (`HostOutside`), and of those two drivers only their browser half (`webDriverEntries`, decision
 * 2026-12-03-the-apps-browser-code-takes-only-a-drivers-browser-half.md; `BrowserServerHalf`). Drizzle itself stays in
 * the narrower `drizzleAppPlaces`.
 *
 * @category getters
 */
export const hostAppPlaces: ReadonlyArray<string> = ["apps/inventory/test/server/", "apps/model/"]

/** Whether a workspace is a context's host. */
const isHost = (kind: WorkspaceKind): boolean => WorkspaceKind.guards.Context(kind) && ContextLayer.is.host(kind.layer)

/**
 * Whether the registry closes the file an entry of a context's package names to an importer: the finding's parts when
 * it does. The ending of a kind under an older name (`renamed`) is asked as that kind.
 */
const closedTo = ({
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
 * Under a pattern key the kind is the specifier's own ending (decision 25b): `./Item/ItemStore.port` resolves through
 * `"./*.port": "./src/*.port.ts"` to `./src/Item/ItemStore.port.ts`.
 *
 * @category getters
 */
export const resolveExport = ({
  exports,
  subpath
}: {
  readonly exports: Readonly<Record<string, unknown>>
  readonly subpath: string
}): O.Option<unknown> =>
  O.orElse(R.get(exports, subpath), () =>
    A.head(
      A.sort(
        A.filterMap(
          R.toEntries(exports),
          Filter.fromPredicateOption(([key, target]) =>
            O.map(
              O.filter(
                patternOf(key),
                ({ prefix, suffix }) =>
                  Str.startsWith(prefix)(subpath) &&
                  Str.endsWith(suffix)(subpath) &&
                  Str.length(subpath) > Str.length(prefix) + Str.length(suffix)
              ),
              ({ prefix, suffix }) => ({
                prefix,
                target: P.isString(target)
                  ? Str.replaceAll(
                      "*",
                      Str.slice(Str.length(prefix), Str.length(subpath) - Str.length(suffix))(subpath)
                    )(target)
                  : target
              })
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
 * Whether a key shuts an `internal/` folder, as Effect writes it: `"./internal/*": null`, or one for a folder nested
 * in a module (`"./Review/internal/*": null`). Its prefix is longer than any `./*.<kind>` key's, so Node takes it
 * first and opens nothing (Benjamin, 2026-12-03, answer A1; `laws internals`, rule `undenied-internal`).
 *
 * @example shutsInternal({ key: "./Review/internal/*", target: null }) // true
 */
const shutsInternal = ({ key, target }: { readonly key: string; readonly target: unknown }): boolean =>
  P.isNull(target) &&
  (key === "./internal/*" || (Str.startsWith("./")(key) && Str.endsWith("/internal/*")(key))) &&
  !Str.includes("*")(Str.slice(0, -1)(key))

/**
 * What a domain's or a contract's `exports` holds that decision 25b does not: a key that names one file, or a pattern
 * that is not the registry's for a kind the layer opens (`patternKey`, `exportedBy`; read by `readPatternKey`, which
 * `laws pattern-keys` reads a UI package's keys by too). `./package.json` is the one key a pattern cannot say, and a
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
  readonly exports: Readonly<Record<string, unknown>>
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

/**
 * Checks every workspace under `apps` and `packages`.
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
  const rootDeclared = R.keys({ ...root.dependencies, ...root.devDependencies })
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
      const readsDocModel = name === "@beep/repo-cli" || name === "@inventory/docs"
      const may = (other: string): boolean =>
        (readsDocModel && other === "@beep/doc-model") ||
        !O.exists(O.all([kind, kindIn(other)]), ([a, b]) => !allowed(a)(b))
      // What its code may import (dependencies and peerDependencies), and what its tests may import besides
      // (devDependencies).
      const forCode = R.keys({ ...workspace.manifest.dependencies, ...workspace.manifest.peerDependencies })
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
          O.filter((other) => O.exists(Result.getSuccess(kindOf(other)), WorkspaceKind.guards.Context)),
          O.flatMap((other) =>
            resolveExport({
              exports: { ...other.manifest.exports },
              subpath: `.${Str.slice(Str.length(imported))(specifier)}`
            })
          ),
          O.filter(P.isString)
        )
      // Drizzle's rule (`drizzlePackages`): where in this workspace a file may import it, and what it may declare.
      const drizzleMayDeclare =
        A.contains(drizzleDrivers, name) || O.exists(kind, (own) => isHost(own) || WorkspaceKind.guards.App(own))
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
      // The app's browser code imports no host, and of a Drizzle driver only its browser half.
      const browserFindings = ({
        file,
        specifier
      }: {
        readonly file: string
        readonly specifier: string
      }): ReadonlyArray<BoundariesFinding> => {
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
        drizzleHere(file)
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
          ? O.map(
              O.filter(
                O.flatMap(contextTarget({ imported, specifier }), endingOf),
                (ending) => ending === tablesOnly || ending === "relations"
              ),
              (ending) => BoundariesFinding.cases.TableOutside.make({ where, specifier, ending })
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
                : A.flatMap(readImports({ file, source: text }), (specifier) =>
                    A.appendAll(drizzleFindings({ file, specifier }), browserFindings({ file, specifier }))
                  )
            )
          ),
        { concurrency: 1 }
      )
      const manifestText = yield* repo.text(manifestFile)
      const fromImportsMap = mappedInto(manifestFile, manifestText)
      const fromExports = O.match(O.flatMap(kind, contextLayerOf), {
        onNone: () => A.empty<BoundariesFinding>(),
        onSome: (layer) =>
          keysAgainstKinds({
            where: repo.relative(manifestFile, repo.root),
            layer,
            exports: { ...workspace.manifest.exports }
          })
      })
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
                if (!Str.startsWith(".")(specifier)) return O.none()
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
              const ofImport = ({ specifier, typeOnly }: WrittenImport): ReadonlyArray<BoundariesFinding> => {
                const byPath = pathFinding(specifier)
                if (O.isSome(byPath)) return A.of(byPath.value)
                const drizzle = drizzleFindings({ file, specifier })
                if (A.isReadonlyArrayNonEmpty(drizzle)) return drizzle
                const browser = browserFindings({ file, specifier })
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
