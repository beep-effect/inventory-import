/**
 * What `create-package` is asked for and what it makes, as schemas (goals/create-package, step 1). The request is
 * the command's flags as closed lists: a name, a family, for some families a layer or a kind, and for a package with
 * module folders the name of its first module. A request that
 * names a package of an offered family becomes one `PackageTarget`, a case for each family; the name and the folder
 * of the package follow from the case alone (`CreatePackage.rules.ts`). Its `package.json` is a value of
 * `PackageJson`, encoded through it, never written as text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { SyncFinding } from "../../Sync.schema.ts"
import { isModuleName, moduleNamePattern } from "../Laws/internal/moduleFoldersCode.ts"

const $I = $RepoCliId.create("commands/CreatePackage/CreatePackage.schema")

/**
 * The families `create-package` makes a package of: each repeats, so a second package of it is ordinary.
 *
 * @category schemas
 */
export const Family = LiteralKit(["context", "drivers", "foundation", "tooling", "ui-system"]).pipe(
  $I.annoteSchema("Family", {
    description: "A family the command makes packages of: a context's layer, a driver, a foundation library, a tool"
  })
)
/** The decoded value of `Family`. */
export type Family = typeof Family.Type
/** The encoded value of `Family`, written out. */
export declare namespace Family {
  export type Encoded = "context" | "drivers" | "foundation" | "tooling" | "ui-system"
}

/**
 * The families with one package each, which the command refuses: there is one kernel, one infrastructure, one
 * ontology and one client.
 *
 * @category schemas
 */
export const Singleton = LiteralKit(["kernel", "infra", "ontology", "web-kit"]).pipe(
  $I.annoteSchema("Singleton", { description: "A family with one package, which the command makes none of" })
)
/** The decoded value of `Singleton`. */
export type Singleton = typeof Singleton.Type
/** The encoded value of `Singleton`, written out. */
export declare namespace Singleton {
  export type Encoded = "kernel" | "infra" | "ontology" | "web-kit"
}

/**
 * Every name `--family` takes: the offered families, the singletons and `app`, so each refused one is refused with
 * its own sentence and a name that is none of them by the flag itself, with the allowed values.
 *
 * @category schemas
 */
export const FamilyName = LiteralKit([
  "context",
  "drivers",
  "foundation",
  "tooling",
  "ui-system",
  "kernel",
  "infra",
  "ontology",
  "web-kit",
  "app"
]).pipe($I.annoteSchema("FamilyName", { description: "A family the repository knows, offered or refused" }))
/** The decoded value of `FamilyName`. */
export type FamilyName = typeof FamilyName.Type
/** The encoded value of `FamilyName`, written out. */
export declare namespace FamilyName {
  export type Encoded = Family.Encoded | Singleton.Encoded | "app"
}

/**
 * The four layers of a context, as a context package's `beep.layer` names them.
 *
 * @category schemas
 */
export const ContextLayer = LiteralKit(["contract", "domain", "host", "web"]).pipe(
  $I.annoteSchema("ContextLayer", { description: "A layer of a context: contract, domain, host or web" })
)
/** The decoded value of `ContextLayer`. */
export type ContextLayer = typeof ContextLayer.Type
/** The encoded value of `ContextLayer`, written out. */
export declare namespace ContextLayer {
  export type Encoded = "contract" | "domain" | "host" | "web"
}

/**
 * The layers of a ui-system package, as the two there are name them: the review kit takes endings, and `ui` is a
 * library (`layerOf` in `Laws/Kinds.schema.ts`).
 *
 * @category schemas
 */
export const UiSystemLayer = LiteralKit(["review", "library"]).pipe(
  $I.annoteSchema("UiSystemLayer", { description: "A layer of a ui-system package: review or library" })
)
/** The decoded value of `UiSystemLayer`. */
export type UiSystemLayer = typeof UiSystemLayer.Type
/** The encoded value of `UiSystemLayer`, written out. */
export declare namespace UiSystemLayer {
  export type Encoded = "review" | "library"
}

/**
 * Every value `--layer` takes: a context's four and a ui-system package's two.
 *
 * @category schemas
 */
export const LayerName = LiteralKit(["contract", "domain", "host", "web", "review", "library"]).pipe(
  $I.annoteSchema("LayerName", { description: "A layer of a context or of a ui-system package" })
)
/** The decoded value of `LayerName`. */
export type LayerName = typeof LayerName.Type
/** The encoded value of `LayerName`, written out. */
export declare namespace LayerName {
  export type Encoded = ContextLayer.Encoded | UiSystemLayer.Encoded
}

/**
 * The kinds of a foundation package, as the folders under `packages/foundation` name them. `browser` is code that
 * runs in the browser and no other kind does (explorations/ideal-architecture/decisions/
 * 2026-11-29-create-package-offers-a-foundation-kind-browser.md).
 *
 * @category schemas
 */
export const FoundationKind = LiteralKit(["browser", "modeling", "primitive", "testing", "typing"]).pipe(
  $I.annoteSchema("FoundationKind", {
    description: "What a foundation package is: browser, modeling, primitive, testing or typing"
  })
)
/** The decoded value of `FoundationKind`. */
export type FoundationKind = typeof FoundationKind.Type
/** The encoded value of `FoundationKind`, written out. */
export declare namespace FoundationKind {
  export type Encoded = "browser" | "modeling" | "primitive" | "testing" | "typing"
}

/**
 * Where a new package's code runs, which sets its TypeScript project and its lint: on Node (a tool, a driver, a
 * model), in the browser with no screens (a foundation package of the kind `browser`), or in the browser with screens
 * (a context's web layer and a ui-system package).
 *
 * @category schemas
 */
export const PackageRuns = LiteralKit(["node", "browser", "screens"]).pipe(
  $I.annoteSchema("PackageRuns", {
    description: "Where a package's code runs: node, browser (no screens) or screens"
  })
)
/** The decoded value of `PackageRuns`. */
export type PackageRuns = typeof PackageRuns.Type
/** The encoded value of `PackageRuns`, written out. */
export declare namespace PackageRuns {
  export type Encoded = "node" | "browser" | "screens"
}

/**
 * A package's own name, or a context's: small letters and digits in at most four words joined by single hyphens,
 * starting with a letter, at most 40 characters. Each word becomes one word of the identity composer's name
 * (`stock-count` is `$StockCountId`), which `@beep/identity` spells for up to four.
 *
 * @category schemas
 */
export const PackageName = S.String.check(S.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+){0,3}$/), S.isMaxLength(40)).pipe(
  $I.annoteSchema("PackageName", { description: "A package's or a context's name: pricing, stock-count" })
)
/** The decoded value of `PackageName`. */
export type PackageName = typeof PackageName.Type
/** The encoded value of `PackageName`, written out. */
export declare namespace PackageName {
  export type Encoded = string
}

/**
 * The folder name of a module of a package with module folders (`Notices`), as `laws module-folders` reads a name in
 * `beep.modules`: one name, no slash, dot or space, never `values` or `internal`. The law's own test, not a copy.
 *
 * @category schemas
 */
export const ModuleName = S.String.check(S.isPattern(moduleNamePattern), S.makeFilter(isModuleName)).pipe(
  $I.annoteSchema("ModuleName", { description: "A module's folder name, as laws module-folders reads one: Notices" })
)
/** The decoded value of `ModuleName`. */
export type ModuleName = typeof ModuleName.Type
/** The encoded value of `ModuleName`, written out. */
export declare namespace ModuleName {
  export type Encoded = string
}

/**
 * What the command is asked: its flags, each from its closed list, before anything is checked against the family.
 *
 * @category schemas
 */
export class PackageRequest extends S.Opaque<PackageRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The package's name, or its context's for a context's layer" })),
    family: FamilyName.pipe(S.annotateKey({ description: "The family to make a package of" })),
    layer: LayerName.pipe(
      S.annotateKey({ description: "The layer, for a context and a ui-system package" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    kind: FoundationKind.pipe(
      S.annotateKey({ description: "The kind, for a foundation package" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    module: S.String.pipe(
      S.annotateKey({ description: "The first module's folder name, for a package with module folders" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    description: S.String.pipe(
      S.annotateKey({ description: "The manifest's description, when one is given" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    dryRun: S.Boolean.pipe(
      S.annotateKey({ description: "Print what would be written, and write nothing" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe($I.annoteSchema("PackageRequest", { description: "The flags of one create-package run" }))
) {}
/** The encoded value of `PackageRequest`, written out. */
export declare namespace PackageRequest {
  export interface Encoded {
    readonly name: string
    readonly family: FamilyName.Encoded
    readonly layer?: LayerName.Encoded
    readonly kind?: FoundationKind.Encoded
    readonly module?: string
    readonly description?: string
    readonly dryRun?: boolean
  }
}

const name = PackageName.pipe(S.annotateKey({ description: "The package's name" }))

const firstModule = ModuleName.pipe(
  S.annotateKey({ description: "Its first module, for a package with module folders: none for any other" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * A layer of a context: `@inventory/<context>-<layer>` at `packages/<context>/<layer>`.
 *
 * @category schemas
 */
export class ContextPackage extends S.Opaque<ContextPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    family: S.tag("context"),
    context: PackageName.pipe(S.annotateKey({ description: "The context's name" })),
    layer: ContextLayer.pipe(S.annotateKey({ description: "Which of its four layers" })),
    module: firstModule
  }).pipe($I.annoteSchema("ContextPackage", { description: "One layer of a context" }))
) {}
/** The encoded value of `ContextPackage`, written out. */
export declare namespace ContextPackage {
  export interface Encoded {
    readonly family: "context"
    readonly context: string
    readonly layer: ContextLayer.Encoded
    readonly module?: string
  }
}

/**
 * A driver: `@beep/<name>` at `packages/drivers/<name>`.
 *
 * @category schemas
 */
export class DriversPackage extends S.Opaque<DriversPackage, { readonly brand: unique symbol }>()(
  S.Struct({ family: S.tag("drivers"), name }).pipe(
    $I.annoteSchema("DriversPackage", { description: "A driver of an outside service" })
  )
) {}
/** The encoded value of `DriversPackage`, written out. */
export declare namespace DriversPackage {
  export interface Encoded {
    readonly family: "drivers"
    readonly name: string
  }
}

/**
 * A foundation library: `@beep/<name>` at `packages/foundation/<kind>/<name>`.
 *
 * @category schemas
 */
export class FoundationPackage extends S.Opaque<FoundationPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    family: S.tag("foundation"),
    name,
    kind: FoundationKind.pipe(S.annotateKey({ description: "The folder of its kind under packages/foundation" }))
  }).pipe($I.annoteSchema("FoundationPackage", { description: "A product-neutral library" }))
) {}
/** The encoded value of `FoundationPackage`, written out. */
export declare namespace FoundationPackage {
  export interface Encoded {
    readonly family: "foundation"
    readonly name: string
    readonly kind: FoundationKind.Encoded
  }
}

/**
 * A tool of the repository: `@beep/<name>` at `packages/tooling/tool/<name>`, beside the repository's CLI.
 *
 * @category schemas
 */
export class ToolingPackage extends S.Opaque<ToolingPackage, { readonly brand: unique symbol }>()(
  S.Struct({ family: S.tag("tooling"), name }).pipe(
    $I.annoteSchema("ToolingPackage", { description: "A tool of the repository" })
  )
) {}
/** The encoded value of `ToolingPackage`, written out. */
export declare namespace ToolingPackage {
  export interface Encoded {
    readonly family: "tooling"
    readonly name: string
  }
}

/**
 * A package of the design system: `@inventory/<name>` at `packages/foundation/ui-system/<name>`.
 *
 * @category schemas
 */
export class UiSystemPackage extends S.Opaque<UiSystemPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    family: S.tag("ui-system"),
    name,
    layer: UiSystemLayer.pipe(S.annotateKey({ description: "A review kit or a library" })),
    module: firstModule
  }).pipe($I.annoteSchema("UiSystemPackage", { description: "A package of the design system" }))
) {}
/** The encoded value of `UiSystemPackage`, written out. */
export declare namespace UiSystemPackage {
  export interface Encoded {
    readonly family: "ui-system"
    readonly name: string
    readonly layer: UiSystemLayer.Encoded
    readonly module?: string
  }
}

/**
 * The one package a run makes, a case for each family.
 *
 * @category schemas
 */
export const PackageTarget = Family.mapMembers(() =>
  Tuple.make(ContextPackage, DriversPackage, FoundationPackage, ToolingPackage, UiSystemPackage)
).pipe(
  S.toTaggedUnion("family"),
  $I.annoteSchema("PackageTarget", { description: "The package a run makes, by its family" })
)
/** The decoded value of `PackageTarget`. */
export type PackageTarget = typeof PackageTarget.Type
/** The encoded value of `PackageTarget`, written out. */
export declare namespace PackageTarget {
  export type Encoded =
    | ContextPackage.Encoded
    | DriversPackage.Encoded
    | FoundationPackage.Encoded
    | ToolingPackage.Encoded
    | UiSystemPackage.Encoded
}

const names = S.Record(S.String, S.String)

/**
 * The `beep` block of a new package's `package.json`: its family, its context, layer or kind where the family has
 * one, and the modules of a package with module folders, its first one listed.
 *
 * @category schemas
 */
export class BeepMeta extends S.Opaque<BeepMeta, { readonly brand: unique symbol }>()(
  S.Struct({
    family: Family.pipe(S.annotateKey({ description: "The package's family" })),
    context: S.String.pipe(
      S.annotateKey({ description: "The context of a context's layer" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    layer: LayerName.pipe(
      S.annotateKey({ description: "The layer of a context's package or a ui-system package" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    kind: S.String.pipe(
      S.annotateKey({ description: "The kind of a foundation package, or `tool`" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    modules: S.Array(ModuleName).pipe(
      S.annotateKey({ description: "The module folders of a package with them, as laws module-folders reads them" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annoteSchema("BeepMeta", { description: "What kind of package this is, for the laws" }))
) {}
/** The encoded value of `BeepMeta`, written out. */
export declare namespace BeepMeta {
  export interface Encoded {
    readonly family: Family.Encoded
    readonly context?: string
    readonly layer?: LayerName.Encoded
    readonly kind?: string
    readonly modules?: ReadonlyArray<string>
  }
}

/**
 * A new package's `package.json`, its keys in the order its siblings write them.
 *
 * @category schemas
 */
export class PackageJson extends S.Opaque<PackageJson, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The package's name" })),
    version: S.String.pipe(S.annotateKey({ description: "Always 0.0.0: no package is published" })),
    private: S.Boolean.pipe(S.annotateKey({ description: "Always true" })),
    description: S.String.pipe(S.annotateKey({ description: "What the package holds" })),
    license: S.String.pipe(S.annotateKey({ description: "The licence, as LICENSE names it" })),
    type: S.Literal("module").pipe(S.annotateKey({ description: "Every package is an ES module" })),
    sideEffects: S.Array(S.String).pipe(S.annotateKey({ description: "None: every module may be left out" })),
    exports: names.pipe(S.annotateKey({ description: "The export map: only ./package.json while it is empty" })),
    scripts: names.pipe(S.annotateKey({ description: "The scripts turbo runs for what it holds" })),
    dependencies: names.pipe(S.annotateKey({ description: "What its source imports" })),
    devDependencies: names.pipe(S.annotateKey({ description: "What its tests and checks use" })),
    peerDependencies: names.pipe(
      S.annotateKey({ description: "What a package with screens takes from the app: React" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    beep: BeepMeta.pipe(S.annotateKey({ description: "What kind of package it is" }))
  }).pipe($I.annoteSchema("PackageJson", { description: "A new package's package.json" }))
) {}
/** The encoded value of `PackageJson`, written out. */
export declare namespace PackageJson {
  export interface Encoded {
    readonly name: string
    readonly version: string
    readonly private: boolean
    readonly description: string
    readonly license: string
    readonly type: "module"
    readonly sideEffects: ReadonlyArray<string>
    readonly exports: { readonly [x: string]: string }
    readonly scripts: { readonly [x: string]: string }
    readonly dependencies: { readonly [x: string]: string }
    readonly devDependencies: { readonly [x: string]: string }
    readonly peerDependencies?: { readonly [x: string]: string }
    readonly beep: BeepMeta.Encoded
  }
}

/**
 * `PackageJson` as the file's text: two spaces a level, as the formatter leaves a `package.json`.
 *
 * @category schemas
 */
export const PackageJsonText = S.fromJsonString(PackageJson, { space: 2 }).pipe(
  $I.annoteSchema("PackageJsonText", { description: "A new package's package.json as its text" })
)
/** The decoded value of `PackageJsonText`. */
export type PackageJsonText = typeof PackageJsonText.Type
/** The encoded value of `PackageJsonText`, written out. */
export declare namespace PackageJsonText {
  export type Encoded = string
}

const dryRun = S.Boolean.pipe(S.annotateKey({ description: "Whether the run writes nothing" }))
const text = S.String.pipe(S.annotateKey({ description: "What to do, and where" }))

/**
 * What `create-package` says: the package, each file and root edit, what config-sync and the install did, and the
 * next steps a person takes.
 *
 * @category schemas
 */
export const CreatePackageFinding = S.TaggedUnion({
  Planned: {
    name: S.String.pipe(S.annotateKey({ description: "The package's name" })),
    folder: S.String.pipe(S.annotateKey({ description: "Its folder, from the root" })),
    dryRun
  },
  File: { path: S.String.pipe(S.annotateKey({ description: "A file of the package, from the root" })), dryRun },
  Edit: {
    file: S.String.pipe(S.annotateKey({ description: "A file outside the package, from the root" })),
    what: S.String.pipe(S.annotateKey({ description: "What the edit adds" })),
    dryRun
  },
  Then: { text },
  Formatted: { files: S.Int.pipe(S.annotateKey({ description: "How many files the formatter read" })) },
  FormatFailed: { output: S.String.pipe(S.annotateKey({ description: "What the formatter said" })) },
  Synced: { finding: SyncFinding.pipe(S.annotateKey({ description: "What config-sync said" })) },
  Installed: {},
  InstallFailed: { output: S.String.pipe(S.annotateKey({ description: "What bun said, its last lines" })) },
  Next: { text }
}).pipe(
  $I.annoteSchema("CreatePackageFinding", {
    description: "What create-package made or would make, what it registered, and what is left to a person"
  })
)
/** The decoded value of `CreatePackageFinding`. */
export type CreatePackageFinding = typeof CreatePackageFinding.Type
/** The encoded value of `CreatePackageFinding`, written out, and each of its cases. */
export declare namespace CreatePackageFinding {
  export type Planned = Extract<CreatePackageFinding, { readonly _tag: "Planned" }>
  export namespace Planned {
    export interface Encoded {
      readonly _tag: "Planned"
      readonly name: string
      readonly folder: string
      readonly dryRun: boolean
    }
  }
  export type File = Extract<CreatePackageFinding, { readonly _tag: "File" }>
  export namespace File {
    export interface Encoded {
      readonly _tag: "File"
      readonly path: string
      readonly dryRun: boolean
    }
  }
  export type Edit = Extract<CreatePackageFinding, { readonly _tag: "Edit" }>
  export namespace Edit {
    export interface Encoded {
      readonly _tag: "Edit"
      readonly file: string
      readonly what: string
      readonly dryRun: boolean
    }
  }
  export type Then = Extract<CreatePackageFinding, { readonly _tag: "Then" }>
  export namespace Then {
    export interface Encoded {
      readonly _tag: "Then"
      readonly text: string
    }
  }
  export type Formatted = Extract<CreatePackageFinding, { readonly _tag: "Formatted" }>
  export namespace Formatted {
    export interface Encoded {
      readonly _tag: "Formatted"
      readonly files: number
    }
  }
  export type FormatFailed = Extract<CreatePackageFinding, { readonly _tag: "FormatFailed" }>
  export namespace FormatFailed {
    export interface Encoded {
      readonly _tag: "FormatFailed"
      readonly output: string
    }
  }
  export type Synced = Extract<CreatePackageFinding, { readonly _tag: "Synced" }>
  export namespace Synced {
    export interface Encoded {
      readonly _tag: "Synced"
      readonly finding: SyncFinding.Encoded
    }
  }
  export type Installed = Extract<CreatePackageFinding, { readonly _tag: "Installed" }>
  export namespace Installed {
    export interface Encoded {
      readonly _tag: "Installed"
    }
  }
  export type InstallFailed = Extract<CreatePackageFinding, { readonly _tag: "InstallFailed" }>
  export namespace InstallFailed {
    export interface Encoded {
      readonly _tag: "InstallFailed"
      readonly output: string
    }
  }
  export type Next = Extract<CreatePackageFinding, { readonly _tag: "Next" }>
  export namespace Next {
    export interface Encoded {
      readonly _tag: "Next"
      readonly text: string
    }
  }
  export type Encoded =
    | Planned.Encoded
    | File.Encoded
    | Edit.Encoded
    | Then.Encoded
    | Formatted.Encoded
    | FormatFailed.Encoded
    | Synced.Encoded
    | Installed.Encoded
    | InstallFailed.Encoded
    | Next.Encoded
}
