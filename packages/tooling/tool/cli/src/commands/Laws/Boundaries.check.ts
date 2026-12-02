/**
 * Which package may import which (BRIEF-contexts.md, "The dependency direction"), held to account. bun hoists one
 * `node_modules`, so an import of a workspace package the importer never declared still resolves; this rule reads
 * every workspace's `package.json` (`beep.family`, and for a context package `beep.context` and `beep.layer`) and
 * every import specifier under its `src` and `test`, and fails on:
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
 * And nothing reaches the scratchpad (`scratchpad/`, decision "the scratchpad", 2026-11-22): neither the root's
 * package.json nor a workspace's declares its package or maps a `#` import into it, and no file imports it, by its
 * name, by a path into its folder or by an alias that climbs into it (`@/../../scratchpad/...`), nor pulls it in
 * through `import.meta.glob` or a stylesheet's `@import` or `@source`. For this one rule a workspace's `scripts`
 * folder, the files at its root (a build's configuration), its stylesheets and the files at the repository's root
 * (`alchemy.run.ts`, what a deploy runs) are read too. A path written some other way, built at run time, is not seen. The scratchpad
 * imports every package; if a package could import it back, an experiment would be part of the app.
 *
 * And a file of a context's package is loaded only by who its kind is for (goals/module-kinds, step 4;
 * explorations/module-taxonomy, decisions 3 and 5). The row above says a screen may import its context's domain; the
 * registry of kinds (`Kinds.schema.ts`) says which files of it. Each import of a context's package from the `src` of
 * another context package or of an app is resolved through that package's `exports` to a file, by the key as written
 * or by a pattern key as node reads one (`resolveExport`), and the file's ending names its kind: a port, a handler, an in-memory twin, a policy or a saga is never loaded by a screen. `import type`
 * loads nothing and is not asked, nor is a test, nor an entry whose file has no ending the registry knows
 * (`laws block-files` refuses that file where it sits).
 *
 * Every form of import is read: `import`, `export … from`, `import x = require(…)` and `import(…)`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { objectOf, stringsIn } from "../../Sync.rules.ts"
import { Importer, Layer, endingOf, kinds, renamed } from "./Kinds.schema.ts"
import { readImports, readWrittenImports } from "./internal/importsCode.ts"
import { PatternReading, readPatternKey } from "./internal/patternKeysCode.ts"

const $I = $RepoCliId.create("commands/Laws/Boundaries.rules")

/** A TypeScript module the boundaries law reads in a package's `src/` and `test/`: `.ts`, `.mts` or `.tsx`. */
const ModuleFile = S.String.check(S.isPattern(/\.(m?ts|tsx)$/, { expected: "a .ts, .mts or .tsx file" })).pipe(
  $I.annoteSchema("ModuleFile", { description: "A TypeScript module the boundaries law reads in src/ and test/" })
)

/** A code file at the repository's root: JavaScript or TypeScript, of any module kind. */
const RootCodeFile = S.String.check(
  S.isPattern(/\.(c?m?[jt]s|tsx)$/, { expected: "a JavaScript or TypeScript file" })
).pipe($I.annoteSchema("RootCodeFile", { description: "A code file at the repository's root, of any module kind" }))

/** A code file beside a package's `src/`, in its `scripts/` or at its root: `.js`, `.mjs`, `.ts`, `.mts` or `.tsx`. */
const BesideCodeFile = S.String.check(
  S.isPattern(/\.(m?[jt]s|tsx)$/, { expected: "a .js, .mjs, .ts, .mts or .tsx file" })
).pipe($I.annoteSchema("BesideCodeFile", { description: "A code file in a package's scripts/ or at its root" }))

/**
 * What `laws boundaries` finds: every workspace within its row, or a refusal and each import or declaration against
 * it.
 *
 * @category schemas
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
  }
}).pipe(
  $I.annoteSchema("BoundariesFinding", { description: "Every workspace within its row, or each import against it" })
)

/**
 * The decoded value of `BoundariesFinding`.
 *
 * @category models
 */
export type BoundariesFinding = typeof BoundariesFinding.Type

/** The encoded value of `BoundariesFinding`, written out, and each of its cases. */
export declare namespace BoundariesFinding {
  export type Held = Extract<BoundariesFinding, { readonly _tag: "Held" }>
  export namespace Held {
    export interface Encoded {
      readonly _tag: "Held"
      readonly workspaces: number
    }
  }
  export type Refused = Extract<BoundariesFinding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  export type DeclaredAgainstRow = Extract<BoundariesFinding, { readonly _tag: "DeclaredAgainstRow" }>
  export namespace DeclaredAgainstRow {
    export interface Encoded {
      readonly _tag: "DeclaredAgainstRow"
      readonly name: string
      readonly dependency: string
    }
  }
  export type IntoApps = Extract<BoundariesFinding, { readonly _tag: "IntoApps" }>
  export namespace IntoApps {
    export interface Encoded {
      readonly _tag: "IntoApps"
      readonly where: string
      readonly specifier: string
    }
  }
  export type Undeclared = Extract<BoundariesFinding, { readonly _tag: "Undeclared" }>
  export namespace Undeclared {
    export interface Encoded {
      readonly _tag: "Undeclared"
      readonly where: string
      readonly imported: string
      readonly name: string
    }
  }
  export type UndeclaredThirdParty = Extract<BoundariesFinding, { readonly _tag: "UndeclaredThirdParty" }>
  export namespace UndeclaredThirdParty {
    export interface Encoded {
      readonly _tag: "UndeclaredThirdParty"
      readonly where: string
      readonly imported: string
      readonly name: string
    }
  }
  export type TestOnly = Extract<BoundariesFinding, { readonly _tag: "TestOnly" }>
  export namespace TestOnly {
    export interface Encoded {
      readonly _tag: "TestOnly"
      readonly where: string
      readonly imported: string
      readonly name: string
    }
  }
  export type ImportedAgainstRow = Extract<BoundariesFinding, { readonly _tag: "ImportedAgainstRow" }>
  export namespace ImportedAgainstRow {
    export interface Encoded {
      readonly _tag: "ImportedAgainstRow"
      readonly where: string
      readonly imported: string
    }
  }
  export type ClosedKind = Extract<BoundariesFinding, { readonly _tag: "ClosedKind" }>
  export namespace ClosedKind {
    export interface Encoded {
      readonly _tag: "ClosedKind"
      readonly where: string
      readonly specifier: string
      readonly ending: string
      readonly from: Importer.Encoded
      readonly importedBy: ReadonlyArray<Importer.Encoded>
    }
  }
  export type OneFileKey = Extract<BoundariesFinding, { readonly _tag: "OneFileKey" }>
  export namespace OneFileKey {
    export interface Encoded {
      readonly _tag: "OneFileKey"
      readonly where: string
      readonly key: string
      readonly layer: Layer.Encoded
    }
  }
  export type NotAKindPattern = Extract<BoundariesFinding, { readonly _tag: "NotAKindPattern" }>
  export namespace NotAKindPattern {
    export interface Encoded {
      readonly _tag: "NotAKindPattern"
      readonly where: string
      readonly key: string
      readonly layer: Layer.Encoded
    }
  }
  export type DeclaresScratchpad = Extract<BoundariesFinding, { readonly _tag: "DeclaresScratchpad" }>
  export namespace DeclaresScratchpad {
    export interface Encoded {
      readonly _tag: "DeclaresScratchpad"
      readonly name: string
      readonly dependency: string
    }
  }
  export type IntoScratchpad = Extract<BoundariesFinding, { readonly _tag: "IntoScratchpad" }>
  export namespace IntoScratchpad {
    export interface Encoded {
      readonly _tag: "IntoScratchpad"
      readonly where: string
      readonly specifier: string
    }
  }
  export type OutOfPackage = Extract<BoundariesFinding, { readonly _tag: "OutOfPackage" }>
  export namespace OutOfPackage {
    export interface Encoded {
      readonly _tag: "OutOfPackage"
      readonly where: string
      readonly specifier: string
    }
  }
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
    | OneFileKey.Encoded
    | NotAKindPattern.Encoded
    | DeclaresScratchpad.Encoded
    | IntoScratchpad.Encoded
}

const importerName = (from: Importer): string => (from === "app" ? "the app" : `a ${from} package`)

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const boundariesSentence: (finding: BoundariesFinding) => Line = BoundariesFinding.match({
  Held: ({ workspaces }) => out(`check-boundaries OK  ${workspaces} workspaces`),
  Refused: () => err("check-boundaries FAIL"),
  DeclaredAgainstRow: ({ name, dependency }) => err(`  ${name} declares ${dependency}, which its layer may not use`),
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
    )
})

interface Kind {
  readonly family: string
  readonly context: string | undefined
  readonly layer: string | undefined
}

/** What a workspace is, for the table: its family, and for a context package its context and layer. */
const kindOf = (workspace: Workspace): Kind =>
  Str.includes("/apps/")(workspace.dir)
    ? { family: "app", context: undefined, layer: undefined }
    : {
        family: O.getOrElse(
          O.flatMap(workspace.manifest.beep, (block) => block.family),
          () => "unknown"
        ),
        context: O.getOrUndefined(O.flatMap(workspace.manifest.beep, (block) => block.context)),
        layer: O.getOrUndefined(O.flatMap(workspace.manifest.beep, (block) => block.layer))
      }

/**
 * A context package's row. Neither a domain nor a host reads another context's domain, where that domain's aggregates and
 * Api live: one model asks another only through its Api (the library's "Several models",
 * `@alchemy.run/domain/skills/alchemy-domain/references/layout.md`), and the Layer that joins two models lives in the
 * model's Worker, an app, which may import both (host-09).
 */
const contextMay: {
  (b: Kind): (a: Kind) => boolean
  (a: Kind, b: Kind): boolean
} = dual(2, (a: Kind, b: Kind): boolean => {
  const own = a.context === b.context
  if (b.family === "kernel") return true
  if (a.layer === "contract") return false
  if (a.layer === "domain") return own && b.layer === "contract"
  if (a.layer === "host") {
    return (own && (b.layer === "domain" || b.layer === "contract")) || b.layer === "contract" || b.family === "drivers"
  }
  if (a.layer === "web") {
    return (
      (own && (b.layer === "contract" || b.layer === "domain")) ||
      b.family === "ui-system" ||
      b.family === "web-kit" ||
      // A driver's browser half (Better Auth's client as Effects, `@beep/better-auth/Client`): Benjamin, 2026-11-26.
      b.family === "drivers"
    )
  }
  return false
})

/**
 * Whether a workspace of kind `a` may depend on one of kind `b`.
 *
 * Nothing depends on `tooling`: the repository's own commands are run by the root, never imported by a package.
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
 * @category rules
 */
export const allowed =
  (a: Kind) =>
  (b: Kind): boolean => {
    if (b.family === "tooling" || b.family === "infra") return false
    if (b.family === "ontology") return false
    if (a.family === "app") return true
    if (b.family === "app") return false
    if (b.family === "foundation") return true
    if (a.family === "ontology") return b.family === "kernel" || (b.family === "context" && b.layer === "contract")
    if (a.family === "drivers") return b.family === "drivers"
    if (a.family === "ui-system") return b.family === "ui-system"
    if (a.family === "web-kit") return b.family === "kernel"
    if (a.family === "context") return contextMay(a, b)
    return false
  }

/**
 * The one exception to "nothing depends on infra" (Benjamin, 2026-11-26; goals/alchemy-uptake, step 4): the app's
 * stack test deploys the stack of `bun run dev:alchemy` on Alchemy's local providers, and drives it with the app's
 * own API client and upload helpers. So an app may declare an infra package in its devDependencies, never in its
 * dependencies, and a file under the app's `test` folder may import that package's `InventoryDev` entry and no other.
 * Its `src` still may not: nothing that is deployed imports what deploys it.
 *
 * @category rules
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
 * @category rules
 */
export const workerEntry = "Worker"

/**
 * The one app an infra package may declare: the model's Worker (`workerEntry`).
 *
 * @category rules
 */
export const modelApp = "@inventory/model-app"

/** Who a workspace is to the registry of kinds: the app, a layer of a context, or nobody it has a row for. */
const importerOf = (kind: Kind): O.Option<Importer> =>
  kind.family === "app" ? O.some<Importer>("app") : S.decodeUnknownOption(Importer)(kind.layer)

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
  }).pipe($I.annoteSchema("KeyPattern", { description: "A pattern key of exports, split at its one *" }))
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
  })
)

/** A key of `exports` written as a pattern, split at its one `*`. */
const patternOf = (key: string): O.Option<KeyPattern> => S.decodeOption(PatternKeyText)(key)

/**
 * The target an entry of `exports` gives a subpath, as node resolves it: the key as written, else the pattern whose
 * prefix and suffix the subpath has, the longest prefix first, with its `*` written as what the subpath holds there.
 * Under a pattern key the kind is the specifier's own ending (decision 25b): `./Item/ItemStore.port` resolves through
 * `"./*.port": "./src/*.port.ts"` to `./src/Item/ItemStore.port.ts`.
 *
 * @category rules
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
        A.flatMap(R.toEntries(exports), ([key, target]) =>
          O.toArray(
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
 * What a domain's or a contract's `exports` holds that decision 25b does not: a key that names one file, or a pattern
 * that is not the registry's for a kind the layer opens (`patternKey`, `exportedBy`; read by `readPatternKey`, which
 * `laws pattern-keys` reads a UI package's keys by too). `./package.json` is the one key a pattern cannot say. A UI
 * package's keys are `laws pattern-keys`', and the kit's vendored keys `laws exports`'.
 *
 * @category rules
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
        if (!Str.includes("*")(key)) return A.of(BoundariesFinding.cases.OneFileKey.make({ where, key, layer }))
        return PatternReading.guards.Opened(readPatternKey({ key, target, layer }))
          ? A.empty<BoundariesFinding>()
          : A.of(BoundariesFinding.cases.NotAKindPattern.make({ where, key, layer }))
      })
    : A.empty<BoundariesFinding>()

const Declared = S.Record(S.String, S.String).pipe(S.withDecodingDefaultKey(Effect.succeed({})))
/** The part of the root manifest this rule reads: what it declares for every workspace. */
class RootDeclared extends S.Opaque<RootDeclared, { readonly brand: unique symbol }>()(
  S.Struct({ dependencies: Declared, devDependencies: Declared })
) {}

const packageOf = (specifier: string): string =>
  Str.startsWith("@")(specifier)
    ? A.join(A.take(Str.split("/")(specifier), 2), "/")
    : A.head(Str.split("/")(specifier)).pipe(O.getOrElse(() => specifier))

// A package's name as npm allows it, with or without a scope and a path inside it: the app's own `@/` alias and a
// path are not one.
const packageName = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:\/[A-Za-z0-9._~@/-]*)?(?:\?[a-z]+)?$/

/**
 * True for a specifier that names a package to install: not a path, not a built-in of the runtime, not one of the
 * build's own modules.
 */
const isThirdParty = (specifier: string): boolean =>
  packageName.test(specifier) && !/^(node|bun|virtual|cloudflare):/.test(specifier)

/**
 * Checks every workspace under `apps` and `packages`.
 *
 * @category rules
 */
export const boundaries = Effect.fn("Boundaries.boundaries")(function* (): Effect.fn.Return<
  ReadonlyArray<BoundariesFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const byName = R.fromEntries(
    A.flatMap(workspaces, (workspace) =>
      A.map(O.toArray(workspace.manifest.name), (name) => [name, workspace] as const)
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
    return A.filter(files, (file) => !Str.includes("/node_modules/")(file) && S.is(ModuleFile)(file))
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
    const path = Str.replace(/^!/, "")(specifier)
    if (O.contains(scratchName, packageOf(path))) return true
    if (Str.startsWith(".")(path)) {
      return Str.startsWith(`${scratchDir}/`)(`${repo.resolve(repo.dirname(file), path)}/`)
    }
    const parts = Str.split("/")(path)
    return !packageName.test(path) && A.contains(parts, "..") && A.contains(parts, scratchpadFolder)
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
    A.filter(rootEntries, (entry) => !entry.directory && S.is(RootCodeFile)(entry.name)),
    (entry) => entry.path
  )
  const fromRootFiles = yield* Effect.forEach(
    rootFiles,
    (file) => Effect.map(repo.text(file), (text) => reaching(file, text)),
    { concurrency: 1 }
  )
  const rootManifestFile = repo.join(repo.root, "package.json")
  const rootManifestText = yield* repo.text(rootManifestFile)
  const fromRootManifest = A.appendAll(
    A.map(
      A.filter(R.keys({ ...root.dependencies, ...root.devDependencies }), (dependency) =>
        O.contains(scratchName, dependency)
      ),
      (dependency) => BoundariesFinding.cases.DeclaresScratchpad.make({ name: "the root's package.json", dependency })
    ),
    mappedInto(rootManifestFile, rootManifestText)
  )
  const perWorkspace = yield* Effect.forEach(
    workspaces,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<ReadonlyArray<BoundariesFinding>, RepoError> {
      // A workspace with no name is named by its folder, never as "undefined".
      const name = O.getOrElse(workspace.manifest.name, () => repo.relative(workspace.dir, repo.root))
      const kind = kindOf(workspace)
      const may = (other: string): boolean => R.get(byName, other).pipe(O.map(kindOf), O.exists(allowed(kind)))
      // What its code may import (dependencies and peerDependencies), and what its tests may import besides
      // (devDependencies).
      const forCode = R.keys({ ...workspace.manifest.dependencies, ...workspace.manifest.peerDependencies })
      const forTests = A.appendAll(forCode, R.keys({ ...workspace.manifest.devDependencies }))
      const declared = A.filter(forTests, (dependency) => R.has(byName, dependency))
      // The stack test's exception (`localStackEntry`): an infra package, declared by an app for its tests only.
      const isInfra = (other: string): boolean =>
        R.get(byName, other).pipe(
          O.map(kindOf),
          O.exists((other) => other.family === "infra")
        )
      const forStackTest = (dependency: string): boolean =>
        kind.family === "app" && isInfra(dependency) && !A.contains(forCode, dependency)
      // The model Worker's exception (`workerEntry`): the one app it names, declared by an infra package.
      const forStack = (dependency: string): boolean =>
        kind.family === "infra" &&
        dependency === modelApp &&
        R.get(byName, dependency).pipe(
          O.map(kindOf),
          O.exists((other) => other.family === "app")
        )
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
          from: importerOf(kind),
          target: R.get(byName, imported).pipe(
            O.filter((other) => kindOf(other).family === "context"),
            O.flatMap((other) =>
              resolveExport({
                exports: { ...other.manifest.exports },
                subpath: `.${Str.slice(Str.length(imported))(specifier)}`
              })
            ),
            // An entry written as conditions names no one file, and is not asked.
            O.filter(P.isString)
          )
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
        A.map(
          A.filter(forTests, (dependency) => O.contains(scratchName, dependency)),
          (dependency) => BoundariesFinding.cases.DeclaresScratchpad.make({ name, dependency })
        )
      )
      const inSrc = yield* sources(repo.join(workspace.dir, "src"))
      const inTest = yield* sources(repo.join(workspace.dir, "test"))
      // Read for the scratchpad's rule only: the package's scripts, and the files at its root.
      const underScripts = yield* repo.files(repo.join(workspace.dir, "scripts"))
      const inScripts = A.filter(
        underScripts,
        (file) => !Str.includes("/node_modules/")(file) && S.is(BesideCodeFile)(file)
      )
      const atRoot = yield* repo.entries(workspace.dir)
      const beside = A.appendAll(
        inScripts,
        A.map(
          A.filter(atRoot, (entry) => !entry.directory && S.is(BesideCodeFile)(entry.name)),
          (entry) => entry.path
        )
      )
      const underSrc = yield* repo.files(repo.join(workspace.dir, "src"))
      const stylesheets = A.filter(
        A.appendAll(
          underSrc,
          A.map(atRoot, (entry) => entry.path)
        ),
        (file) => !Str.includes("/node_modules/")(file) && Str.endsWith(".css")(file)
      )
      const fromBeside = yield* Effect.forEach(
        A.appendAll(beside, stylesheets),
        (file) => Effect.map(repo.text(file), (text) => reaching(file, text)),
        { concurrency: 1 }
      )
      const manifestFile = repo.join(workspace.dir, "package.json")
      const manifestText = yield* repo.text(manifestFile)
      const fromImportsMap = mappedInto(manifestFile, manifestText)
      const fromExports =
        kind.family === "context"
          ? O.match(S.decodeUnknownOption(Layer)(kind.layer), {
              onNone: () => A.empty<BoundariesFinding>(),
              onSome: (layer) =>
                keysAgainstKinds({
                  where: repo.relative(manifestFile, repo.root),
                  layer,
                  exports: { ...workspace.manifest.exports }
                })
            })
          : A.empty<BoundariesFinding>()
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
                if (kind.family !== "app" && Str.includes("apps/")(specifier)) {
                  return O.some(BoundariesFinding.cases.IntoApps.make({ where, specifier }))
                }
                const reached = ownerOf(repo.resolve(repo.dirname(file), Str.replace(/\?.*$/, "")(specifier)))
                return O.isSome(reached) && reached.value !== workspace.dir
                  ? O.some(BoundariesFinding.cases.OutOfPackage.make({ where, specifier }))
                  : O.none()
              }
              const globbed = A.map(
                A.filter(named(file, text), (specifier) => intoScratchpad(file, specifier)),
                (specifier) => BoundariesFinding.cases.IntoScratchpad.make({ where, specifier })
              )
              return A.appendAll(
                globbed,
                A.flatMap(readWrittenImports({ file, source: text }), ({ specifier, typeOnly }) => {
                  const byPath = pathFinding(specifier)
                  if (O.isSome(byPath)) return A.of(byPath.value)
                  const imported = packageOf(specifier)
                  if (imported === name) return A.empty<BoundariesFinding>()
                  if (!R.has(byName, imported)) {
                    if (!isThirdParty(specifier) || A.contains(thirdParty, imported))
                      return A.empty<BoundariesFinding>()
                    // Declared by the workspace for its tests only: said as that, with where to move it.
                    return A.contains(forTests, imported)
                      ? testOnlyFinding(imported)
                      : A.of(BoundariesFinding.cases.UndeclaredThirdParty.make({ where, imported, name }))
                  }
                  if (!A.contains(declared, imported)) {
                    return A.of(BoundariesFinding.cases.Undeclared.make({ where, imported, name }))
                  }
                  // Before the exceptions: the Worker's is for the code, so declared for the tests only it is not there.
                  if (testOnly(imported)) return testOnlyFinding(imported)
                  if (!code && forStackTest(imported) && specifier === `${imported}/${localStackEntry}`) {
                    return A.empty<BoundariesFinding>()
                  }
                  if (code && forStack(imported) && specifier === `${imported}/${workerEntry}`) {
                    return A.empty<BoundariesFinding>()
                  }
                  if (!may(imported)) {
                    return A.of(BoundariesFinding.cases.ImportedAgainstRow.make({ where, imported }))
                  }
                  return code && !typeOnly ? closedKind({ where, imported, specifier }) : A.empty<BoundariesFinding>()
                })
              )
            })
          ),
        { concurrency: 1 }
      )
      return A.flatten([fromManifest, fromExports, A.flatten(fromFiles), A.flatten(fromBeside), fromImportsMap])
    }),
    { concurrency: 1 }
  )
  // One line per problem, as the person reads it: the same import twice in a file is said once.
  const problems = A.dedupeWith(
    A.flatten([fromRootManifest, A.flatten(fromRootFiles), A.flatten(perWorkspace)]),
    (a, b) => boundariesSentence(a).text === boundariesSentence(b).text
  )
  return A.isArrayNonEmpty(problems)
    ? A.prepend<BoundariesFinding, BoundariesFinding>(problems, BoundariesFinding.cases.Refused.make({}))
    : A.of<BoundariesFinding>(BoundariesFinding.cases.Held.make({ workspaces: workspaces.length }))
})
