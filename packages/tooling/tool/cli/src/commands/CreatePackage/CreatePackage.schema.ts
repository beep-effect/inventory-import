/**
 * Schemas for the package scaffolder’s inputs and generated files. The request is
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

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import {
  ContextLayer,
  Family,
  FamilyName,
  UiSystemLayer,
  WorkspaceRepository,
  WorkspaceType
} from "../../Repo.schema.ts"
import { SyncFinding } from "../../Sync.schema.ts"
import { $I } from "../../internal/identity.ts"
import { ModuleName } from "../Laws/internal/moduleFoldersCode.ts"

/**
 * A layer of a context: contract, domain, host, local or web
 *
 * @category models
 */
export { ContextLayer }

/**
 * A family the command makes packages of: a context's layer, a driver, a foundation library, a tool
 *
 * @category models
 */
export { Family }

/**
 * A family the repository knows, offered or refused
 *
 * @category models
 */
export { FamilyName }

/**
 * A layer of a ui-system package: review or library
 *
 * @category models
 */
export { UiSystemLayer }

/**
 * A layer of a context or of a ui-system package
 *
 * **Details**
 *
 * Every value `--layer` takes: a context's four and a ui-system package's two.
 *
 * @see {@link LayerName.Encoded} for the input alternatives `ContextLayer.Encoded` and `UiSystemLayer.Encoded`
 * @category models
 */
// literal-case: typed on the command line (`create-package --layer`) and written to package.json beep.layer
export const LayerName = LiteralKit(["contract", "domain", "host", "local", "web", "review", "library"]).pipe(
  $I.annotate("LayerName", { description: "A layer of a context or of a ui-system package" })
)
export type LayerName = typeof LayerName.Type
export declare namespace LayerName {
  /**
   * The encoded form accepted by the `LayerName` schema.
   *
   * @see {@link LayerName} for the schema that distinguishes the cases `ContextLayer.Encoded` and `UiSystemLayer.Encoded`
   * @category models
   */
  export type Encoded = ContextLayer.Encoded | UiSystemLayer.Encoded
}

/**
 * What a foundation package is: browser, capability, modeling, primitive, testing or typing
 *
 * **Details**
 *
 * Choose the browser kind for code that requires browser APIs. The other kinds run independently of those APIs. A
 * capability package is a technical capability with behaviour at run time: it may run in any runtime, and one that
 * uses Node is never imported by Worker or browser code.
 *
 * @see {@link FoundationKind.Encoded} for the input alternatives including `"browser"` and `"capability"`
 * @category models
 */
// decision: create-package-offers-a-foundation-kind-browser
// decision: a-capability-package-may-run-anywhere-node-ones-stay-out-of-the-worker
// literal-case: typed on the command line (`create-package --kind`), written to package.json beep.kind and a folder name
export const FoundationKind = LiteralKit(["browser", "capability", "modeling", "primitive", "testing", "typing"]).pipe(
  $I.annotate("FoundationKind", {
    description: "What a foundation package is: browser, capability, modeling, primitive, testing or typing"
  })
)
export type FoundationKind = typeof FoundationKind.Type
export declare namespace FoundationKind {
  /**
   * `FoundationKind` encodes as `"browser"`, `"capability"`, `"modeling"`, `"primitive"`, `"testing"`, or `"typing"`.
   *
   * @see {@link FoundationKind} for the schema that distinguishes the cases including `"browser"` and `"capability"`
   * @category models
   */
  export type Encoded = "browser" | "capability" | "modeling" | "primitive" | "testing" | "typing"
}

/**
 * Where a package's code runs: node, browser (no screens) or screens
 *
 * **Details**
 *
 * Where a new package's code runs, which sets its TypeScript project and its lint: on Node (a tool, a driver, a
 * model), in the browser with no screens (a foundation package of the kind `browser`), or in the browser with screens
 * (a context's web layer and a ui-system package).
 *
 * @see {@link PackageRuns.Encoded} for the input alternatives including `"Node"` and `"Browser"`
 * @see {@link FoundationKind} for the foundation categories that determine the runtime
 * @category models
 */
export const PackageRuns = LiteralKit(["Node", "Browser", "Screens"]).pipe(
  $I.annotate("PackageRuns", {
    description: "Where a package's code runs: node, browser (no screens) or screens"
  })
)
export type PackageRuns = typeof PackageRuns.Type
export declare namespace PackageRuns {
  /**
   * The encoded value of `PackageRuns`, written out.
   *
   * @see {@link PackageRuns} for the schema that distinguishes the cases including `"Node"` and `"Browser"`
   * @category models
   */
  export type Encoded = "Node" | "Browser" | "Screens"
}

/**
 * A package's or a context's name: pricing, stock-count
 *
 * **Details**
 *
 * A package's own name, or a context's: small letters and digits in words joined by single hyphens,
 * starting with a letter, at most 40 characters.
 *
 * @see {@link PackageName.Encoded} for the package name supplied as a string
 * @category models
 */
export const PackageName = S.String.check(S.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/), S.isMaxLength(40)).pipe(
  $I.annotate("PackageName", { description: "A package's or a context's name: pricing, stock-count" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type PackageName = typeof PackageName.Type
export declare namespace PackageName {
  /**
   * The encoded value of `PackageName`, written out.
   *
   * @see {@link PackageName} for the schema that checks the package name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * When to use the package, on one line
 *
 * @see {@link PackageDescription.Encoded} for the package description supplied as a string
 * @category models
 */
export const PackageDescription = S.Trim.check(S.isPattern(/^[^\r\n]+$/)).pipe(
  $I.annotate("PackageDescription", { description: "When to use the package, on one line" })
)

export type PackageDescription = typeof PackageDescription.Type
export declare namespace PackageDescription {
  /**
   * The description before trimming.
   *
   * @see {@link PackageDescription} for the schema that checks the package description supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The flags for a package scaffolding request
 *
 * **Details**
 *
 * What the command is asked: its flags, the family, layer and kind each from its closed list, before anything is checked against the family.
 *
 * @see {@link PackageRequest.Encoded} for fields such as `name` and `family`
 * @see {@link FamilyName} for the available package families
 * @see {@link FoundationKind} for the kinds of foundation package
 * @see {@link LayerName} for the layer names for context and UI packages
 * @category models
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
    description: PackageDescription.pipe(S.annotateKey({ description: "When to use this package" })),
    dryRun: S.Boolean.pipe(
      S.annotateKey({ description: "Print what would be written, and write nothing" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe($I.annotate("PackageRequest", { description: "The flags for a package scaffolding request" }))
) {}
export declare namespace PackageRequest {
  /**
   * The encoded value of `PackageRequest`, written out.
   *
   * @see {@link PackageRequest} for the schema that checks fields such as `name` and `family`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly family: FamilyName.Encoded
    readonly layer?: LayerName.Encoded
    readonly kind?: FoundationKind.Encoded
    readonly module?: string
    readonly description: string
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
 * One layer of a context
 *
 * **Details**
 *
 * A layer of a context: `@inventory/<context>-<layer>` nested under the context by layer.
 *
 * @see {@link ContextPackage.Encoded} for fields such as `family` and `context`
 * @category models
 */
export class ContextPackage extends S.Opaque<ContextPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the beep.family words people write in each package.json
    family: S.tag("context"),
    context: PackageName.pipe(S.annotateKey({ description: "The context's name" })),
    layer: ContextLayer.pipe(S.annotateKey({ description: "Which of its four layers" })),
    module: firstModule
  }).pipe($I.annotate("ContextPackage", { description: "One layer of a context" }))
) {}
export declare namespace ContextPackage {
  /**
   * The encoded value of `ContextPackage`, written out.
   *
   * @see {@link ContextPackage} for the schema that checks fields such as `family` and `context`
   * @category models
   */
  export interface Encoded {
    readonly family: "context"
    readonly context: string
    readonly layer: ContextLayer.Encoded
    readonly module?: string
  }
}

/**
 * A driver of an outside service
 *
 * **Details**
 *
 * A driver: `@beep/<name>` in its own driver folder.
 *
 * @see {@link DriversPackage.Encoded} for the `family` and `name` fields
 * @category models
 */
export class DriversPackage extends S.Opaque<DriversPackage, { readonly brand: unique symbol }>()(
  // literal-case: the beep.family words people write in each package.json
  S.Struct({ family: S.tag("drivers"), name }).pipe(
    $I.annotate("DriversPackage", { description: "A driver of an outside service" })
  )
) {}
export declare namespace DriversPackage {
  /**
   * The encoded value of `DriversPackage`, written out.
   *
   * @see {@link DriversPackage} for the schema that checks the `family` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly family: "drivers"
    readonly name: string
  }
}

/**
 * A product-neutral library
 *
 * **Details**
 *
 * A foundation library: `@beep/<name>` under its foundation kind.
 *
 * @see {@link FoundationPackage.Encoded} for fields such as `family` and `name`
 * @see {@link FoundationKind} for the permitted foundation categories
 * @category models
 */
export class FoundationPackage extends S.Opaque<FoundationPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the beep.family words people write in each package.json
    family: S.tag("foundation"),
    name,
    kind: FoundationKind.pipe(S.annotateKey({ description: "The folder of its kind under packages/foundation" }))
  }).pipe($I.annotate("FoundationPackage", { description: "A product-neutral library" }))
) {}
export declare namespace FoundationPackage {
  /**
   * The encoded value of `FoundationPackage`, written out.
   *
   * @see {@link FoundationPackage} for the schema that checks fields such as `family` and `name`
   * @category models
   */
  export interface Encoded {
    readonly family: "foundation"
    readonly name: string
    readonly kind: FoundationKind.Encoded
  }
}

/**
 * A tool of the repository
 *
 * **Details**
 *
 * A tool of the repository: `@beep/<name>` in its own tooling folder, beside the repository's CLI.
 *
 * @see {@link ToolingPackage.Encoded} for the `family` and `name` fields
 * @category models
 */
export class ToolingPackage extends S.Opaque<ToolingPackage, { readonly brand: unique symbol }>()(
  // literal-case: the beep.family words people write in each package.json
  S.Struct({ family: S.tag("tooling"), name }).pipe(
    $I.annotate("ToolingPackage", { description: "A tool of the repository" })
  )
) {}
export declare namespace ToolingPackage {
  /**
   * The encoded value of `ToolingPackage`, written out.
   *
   * @see {@link ToolingPackage} for the schema that checks the `family` and `name` fields
   * @category models
   */
  export interface Encoded {
    readonly family: "tooling"
    readonly name: string
  }
}

/**
 * A package of the design system
 *
 * **Details**
 *
 * A package of the design system: `@inventory/<name>` in the UI system.
 *
 * @see {@link UiSystemPackage.Encoded} for fields such as `family` and `name`
 * @category models
 */
export class UiSystemPackage extends S.Opaque<UiSystemPackage, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the beep.family words people write in each package.json
    family: S.tag("ui-system"),
    name,
    layer: UiSystemLayer.pipe(S.annotateKey({ description: "A review kit or a library" })),
    module: firstModule
  }).pipe($I.annotate("UiSystemPackage", { description: "A package of the design system" }))
) {}
export declare namespace UiSystemPackage {
  /**
   * The encoded value of `UiSystemPackage`, written out.
   *
   * @see {@link UiSystemPackage} for the schema that checks fields such as `family` and `name`
   * @category models
   */
  export interface Encoded {
    readonly family: "ui-system"
    readonly name: string
    readonly layer: UiSystemLayer.Encoded
    readonly module?: string
  }
}

/**
 * The package a run makes, by its family
 *
 * **Details**
 *
 * The one package a run makes, a case for each family.
 *
 * @see {@link PackageTarget.Encoded} for the input alternatives including `ContextPackage.Encoded` and `DriversPackage.Encoded`
 * @see {@link UiSystemPackage} for the fields that identify a UI component
 * @see {@link ToolingPackage} for the fields that identify a tool
 * @see {@link FoundationPackage} for the fields that identify a foundation module
 * @see {@link DriversPackage} for the fields that identify a driver
 * @see {@link ContextPackage} for the fields that identify a context layer
 * @category models
 */
export const PackageTarget = Family.mapMembers(() =>
  Tuple.make(ContextPackage, DriversPackage, FoundationPackage, ToolingPackage, UiSystemPackage)
).pipe(
  S.toTaggedUnion("family"),
  $I.annotate("PackageTarget", { description: "The package a run makes, by its family" }),
  withStatics((schema) => ({
    /**
     * Whether a package is a context's domain: it gets the multi-project vitest config and a `turbo.json`, and its proof
     * scripts come with its first proof.
     *
     * @category models
     */
    isDomain: schema.match({
      context: ({ layer }) => layer === "domain",
      drivers: () => false,
      foundation: () => false,
      tooling: () => false,
      "ui-system": () => false
    })
  })),
  withStatics((schema) => ({
    flagsOf: schema.match({
      context: ({ layer }) => `--family context --layer ${layer}`,
      drivers: () => "--family drivers",
      foundation: ({ kind }) => `--family foundation --kind ${kind}`,
      tooling: () => "--family tooling",
      "ui-system": ({ layer }) => `--family ui-system --layer ${layer}`
    })
  })),
  withStatics((schema) => ({
    /**
     * What a package is, in the words a description and a header start from.
     *
     * @category rules
     */
    wordsOf: schema.match({
      context: ({ context, layer }) => `the ${context} context's ${layer}`,
      drivers: ({ name }) => `the ${name} driver`,
      foundation: ({ name, kind }) => `the ${name} library (${kind})`,
      tooling: ({ name }) => `the ${name} tool`,
      "ui-system": ({ name, layer }) => `the ${name} package of the design system (${layer})`
    }),
    /**
     * A package's name: `@inventory/<context>-<layer>` for a context's layer and `@inventory/<name>` for a ui-system
     * package; `@beep/<name>` for a driver, a foundation library and a tool.
     *
     * @category rules
     */
    packageNameOf: schema.match({
      context: ({ context, layer }) => `@inventory/${context}-${layer}`,
      drivers: ({ name }) => `@beep/${name}`,
      foundation: ({ name }) => `@beep/${name}`,
      tooling: ({ name }) => `@beep/${name}`,
      "ui-system": ({ name }) => `@inventory/${name}`
    }),
    /**
     * A package's folder, from the root.
     *
     * @category rules
     */
    folderOf: schema.match({
      context: ({ context, layer }) => `packages/${context}/${layer}`,
      drivers: ({ name }) => `packages/drivers/${name}`,
      foundation: ({ name, kind }) => `packages/foundation/${kind}/${name}`,
      tooling: ({ name }) => `packages/tooling/tool/${name}`,
      "ui-system": ({ name }) => `packages/foundation/ui-system/${name}`
    })
  }))
)
export type PackageTarget = typeof PackageTarget.Type
export declare namespace PackageTarget {
  /**
   * The encoded value of `PackageTarget`, written out.
   *
   * @see {@link PackageTarget} for the schema that distinguishes the cases including `ContextPackage.Encoded` and `DriversPackage.Encoded`
   * @category models
   */
  export type Encoded =
    | ContextPackage.Encoded
    | DriversPackage.Encoded
    | FoundationPackage.Encoded
    | ToolingPackage.Encoded
    | UiSystemPackage.Encoded
}

const names = S.Record(S.String, S.String)

/**
 * What kind of package this is, for the laws
 *
 * **Details**
 *
 * The `beep` block of a new package's `package.json`: its family, its context, layer or kind where the family has
 * one, and the modules of a package with module folders, its first one listed.
 *
 * @see {@link BeepMeta.Encoded} for fields such as `family` and `context`
 * @category models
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
  }).pipe($I.annotate("BeepMeta", { description: "What kind of package this is, for the laws" }))
) {}
export declare namespace BeepMeta {
  /**
   * The encoded value of `BeepMeta`, written out.
   *
   * @see {@link BeepMeta} for the schema that checks fields such as `family` and `context`
   * @category models
   */
  export interface Encoded {
    readonly family: Family.Encoded
    readonly context?: string
    readonly layer?: LayerName.Encoded
    readonly kind?: string
    readonly modules?: ReadonlyArray<string>
  }
}

/**
 * A new package's package.json
 *
 * **Details**
 *
 * A new package's `package.json`, its keys in the order its siblings write them.
 *
 * @see {@link PackageJson.Encoded} for the package fields including `name`, `version` and `type`
 * @see {@link BeepMeta} for the fields under `beep`
 * @see {@link PackageJsonText} for the formatted manifest written to disk
 * @category models
 */
export class PackageJson extends S.Opaque<PackageJson, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The package's name" })),
    version: S.String.pipe(S.annotateKey({ description: "Always 0.0.0: no package is published" })),
    private: S.Boolean.pipe(S.annotateKey({ description: "Always true" })),
    description: S.String.pipe(S.annotateKey({ description: "What the package holds" })),
    license: S.String.pipe(S.annotateKey({ description: "The licence, as LICENSE names it" })),
    repository: WorkspaceRepository.pipe(
      S.annotateKey({ description: "The package directory in the canonical repository" })
    ),
    // literal-case: package.json's type
    type: S.Literal(WorkspaceType).pipe(S.annotateKey({ description: "Every package is an ES module" })),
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
  }).pipe($I.annotate("PackageJson", { description: "A new package's package.json" }))
) {
  static readonly encodeEffect = S.encodeEffect(PackageJson)
}
export declare namespace PackageJson {
  /**
   * The encoded value of `PackageJson`, written out.
   *
   * @see {@link PackageJson} for the schema that checks the entire package manifest
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
    readonly private: boolean
    readonly description: string
    readonly license: string
    readonly repository: { readonly type: "git"; readonly url: string; readonly directory: string }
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
 * A new package's package.json as its text
 *
 * **Details**
 *
 * {@link PackageJson} as the file's text: two spaces a level, as the formatter leaves a `package.json`.
 *
 * @see {@link PackageJsonText.Encoded} for the package json text supplied as a string
 * @category models
 */
export const PackageJsonText = S.fromJsonString(PackageJson, { space: 2 }).pipe(
  $I.annotate("PackageJsonText", { description: "A new package's package.json as its text" }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type PackageJsonText = typeof PackageJsonText.Type
export declare namespace PackageJsonText {
  /**
   * The encoded value of `PackageJsonText`, written out.
   *
   * @see {@link PackageJsonText} for the schema that checks the package json text supplied as a string
   * @category models
   */
  export type Encoded = string
}

const dryRun = S.Boolean.pipe(S.annotateKey({ description: "Whether the run writes nothing" }))
const text = S.String.pipe(S.annotateKey({ description: "What to do, and where" }))

/**
 * Files and registrations a scaffolding run creates or previews, with any remaining manual work
 *
 * **Details**
 *
 * What `create-package` says: the package, each file and root edit, what config-sync and the install did, and the
 * next steps a person takes.
 *
 * @see {@link CreatePackageFinding.Encoded} for the input alternatives including `Planned.Encoded` and `File.Encoded`
 * @category models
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
  $I.annotate("CreatePackageFinding", {
    description: "Files and registrations a scaffolding run creates or previews, with any remaining manual work"
  })
)
export type CreatePackageFinding = typeof CreatePackageFinding.Type
export declare namespace CreatePackageFinding {
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Planned"`.
   *
   * @category models
   */
  export type Planned = Extract<CreatePackageFinding, { readonly _tag: "Planned" }>
  /**
   * The wire representation of the `Planned` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Planned {
    /**
     * The `Planned` case of `CreatePackageFinding` in its serialized form, with `name`, `folder`, `dryRun`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Planned"
      readonly name: string
      readonly folder: string
      readonly dryRun: boolean
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"File"`.
   *
   * @category models
   */
  export type File = Extract<CreatePackageFinding, { readonly _tag: "File" }>
  /**
   * The wire representation of the `File` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace File {
    /**
     * The `File` case of `CreatePackageFinding` in its serialized form, with `path`, `dryRun`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "File"
      readonly path: string
      readonly dryRun: boolean
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Edit"`.
   *
   * @category models
   */
  export type Edit = Extract<CreatePackageFinding, { readonly _tag: "Edit" }>
  /**
   * The wire representation of the `Edit` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Edit {
    /**
     * The `Edit` case of `CreatePackageFinding` in its serialized form, with `file`, `what`, `dryRun`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Edit"
      readonly file: string
      readonly what: string
      readonly dryRun: boolean
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Then"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Then = Extract<CreatePackageFinding, { readonly _tag: "Then" }>
  /**
   * The wire representation of the `Then` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Then {
    /**
     * The `Then` case of `CreatePackageFinding` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Then"
      readonly text: string
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Formatted"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Formatted = Extract<CreatePackageFinding, { readonly _tag: "Formatted" }>
  /**
   * The wire representation of the `Formatted` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Formatted {
    /**
     * The `Formatted` case of `CreatePackageFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Formatted"
      readonly files: number
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"FormatFailed"`. Read the decoded payload from `output`.
   *
   * @category models
   */
  export type FormatFailed = Extract<CreatePackageFinding, { readonly _tag: "FormatFailed" }>
  /**
   * The wire representation of the `FormatFailed` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace FormatFailed {
    /**
     * The `FormatFailed` case of `CreatePackageFinding` in its serialized form, with `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "FormatFailed"
      readonly output: string
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Synced"`. Read the decoded payload from `finding`.
   *
   * @category models
   */
  export type Synced = Extract<CreatePackageFinding, { readonly _tag: "Synced" }>
  /**
   * The wire representation of the `Synced` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Synced {
    /**
     * The `Synced` case of `CreatePackageFinding` in its serialized form, with `finding`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Synced"
      readonly finding: SyncFinding.Encoded
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Installed"`.
   *
   * @category models
   */
  export type Installed = Extract<CreatePackageFinding, { readonly _tag: "Installed" }>
  /**
   * The wire representation of the `Installed` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Installed {
    /**
     * The `Installed` case of `CreatePackageFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Installed"
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"InstallFailed"`. Read the decoded payload from `output`.
   *
   * @category models
   */
  export type InstallFailed = Extract<CreatePackageFinding, { readonly _tag: "InstallFailed" }>
  /**
   * The wire representation of the `InstallFailed` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InstallFailed {
    /**
     * The `InstallFailed` case of `CreatePackageFinding` in its serialized form, with `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "InstallFailed"
      readonly output: string
    }
  }
  /**
   * Narrows `CreatePackageFinding` to records whose `_tag` is `"Next"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Next = Extract<CreatePackageFinding, { readonly _tag: "Next" }>
  /**
   * The wire representation of the `Next` case of `CreatePackageFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Next {
    /**
     * The `Next` case of `CreatePackageFinding` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Next"
      readonly text: string
    }
  }
  /**
   * The encoded form accepted by the `CreatePackageFinding` schema.
   *
   * @see {@link CreatePackageFinding} for the schema that distinguishes the cases including `Planned.Encoded` and `File.Encoded`
   * @category models
   */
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
