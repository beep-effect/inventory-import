/**
 * The files of the repository the rules read, as schemas: a workspace's `package.json` and the ceiling file of a
 * package with screens.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The scratchpad's folder, from the root: a workspace package where an idea is tried against the repository's
 * packages. The build and a deploy never read it; the check holds it to the same formatter, Effect diagnostics, lint
 * and source laws as a package, so code graduates without rework.
 *
 * @category constants
 */
export const scratchpadFolder = "scratchpad"

/**
 * Checks a workspace-relative path or glob before the caller applies its own restrictions on patterns.
 *
 * @category predicates
 */
export const isWorkspacePath = (path: string): boolean =>
  A.every(
    Str.split("/")(path),
    (part) => !Str.isEmpty(part) && part !== "." && part !== ".." && !/[\\:\u0000]/.test(part)
  )

/**
 * The canonical GitHub repository, independent of checkout remotes.
 *
 * @category constants
 */
export const gitHubRepository = "beep-effect/inventory-import"

/**
 * The licence of an owned workspace.
 *
 * @category constants
 */
export const License = "MIT"

/**
 * The version of an owned workspace with no independent release.
 *
 * @category constants
 */
export const PrivateVersion = "0.0.0"

/**
 * The module format of an owned workspace.
 *
 * @category constants
 */
export const WorkspaceType = "module"

/**
 * The Git location of an owned workspace
 *
 * @see {@link WorkspaceRepository.Encoded} for the Git type, clone URL and workspace directory supplied in package.json
 * @category models
 */
export class WorkspaceRepository extends S.Opaque<WorkspaceRepository, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: npm package.json repository.type identifies the Git transport
    type: S.Literal("git").pipe(S.annotateKey({ description: "The npm repository type" })),
    url: S.String.pipe(S.annotateKey({ description: "The canonical clone URL" })),
    directory: S.String.pipe(S.annotateKey({ description: "The POSIX workspace path from the checkout root" }))
  }).pipe($I.annotate("WorkspaceRepository", { description: "The Git location of an owned workspace" }))
) {
  /** Derives npm repository metadata from the workspace's path. */
  static readonly forDirectory = (directory: string): WorkspaceRepository =>
    WorkspaceRepository.make({ type: "git", url: `https://github.com/${gitHubRepository}.git`, directory })
}

export declare namespace WorkspaceRepository {
  /**
   * The encoded fields of {@link WorkspaceRepository}.
   *
   * @see {@link WorkspaceRepository} for the schema that checks the Git type and reads the URL and directory as strings
   * @category models
   */
  export interface Encoded {
    readonly type: "git"
    readonly url: string
    readonly directory: string
  }
}

/**
 * A family the command makes packages of: a context's layer, a driver, a foundation library, a tool
 *
 * **Details**
 *
 * The families `create-package` makes a package of: each repeats, so a second package of it is ordinary.
 *
 * @see {@link Family.Encoded} for the input alternatives including `"context"` and `"drivers"`
 * @category models
 */
// literal-case: the beep.family words people write in each package.json
export const Family = LiteralKit(["context", "drivers", "foundation", "tooling", "ui-system"]).pipe(
  $I.annotate("Family", {
    description: "A family the command makes packages of: a context's layer, a driver, a foundation library, a tool"
  })
)
export type Family = typeof Family.Type
export declare namespace Family {
  /**
   * `Family` encodes as `"context"`, `"drivers"`, `"foundation"`, `"tooling"`, or `"ui-system"`.
   *
   * @see {@link Family} for the schema that distinguishes the cases including `"context"` and `"drivers"`
   * @category models
   */
  export type Encoded = "context" | "drivers" | "foundation" | "tooling" | "ui-system"
}

/**
 * A family with one package, which the command makes none of
 *
 * **Details**
 *
 * The families with one package each, which the command refuses: there is one kernel, one infrastructure, one
 * ontology and one client.
 *
 * @see {@link Singleton.Encoded} for the input alternatives including `"kernel"` and `"infra"`
 * @category models
 */
// literal-case: the beep.family words people write in each package.json
export const Singleton = LiteralKit(["kernel", "infra", "ontology", "web-kit"]).pipe(
  $I.annotate("Singleton", { description: "A family with one package, which the command makes none of" })
)
export type Singleton = typeof Singleton.Type
export declare namespace Singleton {
  /**
   * `Singleton` encodes as `"kernel"`, `"infra"`, `"ontology"`, or `"web-kit"`.
   *
   * @see {@link Singleton} for the schema that distinguishes the cases including `"kernel"` and `"infra"`
   * @category models
   */
  export type Encoded = "kernel" | "infra" | "ontology" | "web-kit"
}

/**
 * A family the repository knows, offered or refused
 *
 * **Details**
 *
 * Every name `--family` takes: the offered families, the singletons and `app`, so each refused one is refused with
 * its own sentence and a name that is none of them by the flag itself, with the allowed values.
 *
 * {@link Family} lists the package families and {@link Singleton} lists names for individual packages.
 *
 * @see {@link FamilyName.Encoded} for the input alternatives including `Family.Encoded` and `Singleton.Encoded`
 * @category models
 */
// literal-case: typed on the command line (`create-package --family`) and written to package.json beep.family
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
]).pipe($I.annotate("FamilyName", { description: "A family the repository knows, offered or refused" }))
export type FamilyName = typeof FamilyName.Type
export declare namespace FamilyName {
  /**
   * The encoded form accepted by the `FamilyName` schema.
   *
   * @see {@link FamilyName} for the schema that distinguishes the cases including {@link Family.Encoded} and {@link Singleton.Encoded}
   * @category models
   */
  export type Encoded = Family.Encoded | Singleton.Encoded | "app"
}

/**
 * A layer of a context: contract, domain, host, local or web
 *
 * **Details**
 *
 * The four layers of a context, as a context package's `beep.layer` names them.
 *
 * @see {@link ContextLayer.Encoded} for the input alternatives including `"contract"` and `"domain"`
 * @see {@link BeepBlock} for where a context package declares its layer
 * @category models
 */
// literal-case: the beep.layer words people write in each package.json, the context folder names too
export const ContextLayer = LiteralKit(["contract", "domain", "host", "local", "web"]).pipe(
  $I.annotate("ContextLayer", { description: "A layer of a context: contract, domain, host, local or web" })
)
export type ContextLayer = typeof ContextLayer.Type
export declare namespace ContextLayer {
  /**
   * `ContextLayer` encodes as `"contract"`, `"domain"`, `"host"`, `"local"`, or `"web"`.
   *
   * @see {@link ContextLayer} for the schema that distinguishes the cases including `"contract"` and `"domain"`
   * @category models
   */
  export type Encoded = "contract" | "domain" | "host" | "local" | "web"
}

/**
 * A layer of a ui-system package: review or library
 *
 * **Details**
 *
 * The layers of a ui-system package, as the two there are name them: the review kit takes endings, and `ui` is a
 * library. The naming law reads this classification through `layerOf`.
 *
 * @see {@link UiSystemLayer.Encoded} for the input alternatives `"review"` and `"library"`
 * @category models
 */
// literal-case: the beep.layer words people write in each package.json
export const UiSystemLayer = LiteralKit(["review", "library"]).pipe(
  $I.annotate("UiSystemLayer", { description: "A layer of a ui-system package: review or library" })
)
export type UiSystemLayer = typeof UiSystemLayer.Type
export declare namespace UiSystemLayer {
  /**
   * `UiSystemLayer` encodes as `"review"` or `"library"`.
   *
   * @see {@link UiSystemLayer} for the schema that distinguishes the cases `"review"` and `"library"`
   * @category models
   */
  export type Encoded = "review" | "library"
}

const names = S.Record(S.String, S.Unknown)

/**
 * A workspace's family, for a context package its context and layer, and its module folders
 *
 * **Details**
 *
 * The `beep` block of a workspace's `package.json`: what kind of package it is, for the boundaries rule.
 *
 * The layer names come from {@link ContextLayer} for contexts and {@link UiSystemLayer} for UI packages.
 *
 * @see {@link BeepBlock.Encoded} for fields such as `family` and `context`
 * @category models
 */
export class BeepBlock extends S.Class<BeepBlock, { readonly brand: unique symbol }>($I.id("BeepBlock"))(
  {
    family: S.String.pipe(
      S.annotateKey({ description: "foundation, drivers, kernel, context, ..." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    context: S.String.pipe(
      S.annotateKey({ description: "The bounded context of a context package" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    layer: S.String.pipe(
      S.annotateKey({
        description: "contract, domain, host, local or web of a context; review or library of ui-system"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    modules: S.String.pipe(
      S.Array,
      S.annotateKey({
        description:
          "The module folders of a package with module folders (a slice's web package, the review region, the app's src/web/), each a folder of its source and of its tests, named for what the person sees"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "A workspace's family, for a context package its context and layer, and its module folders"
  }
) {}

export declare namespace BeepBlock {
  /**
   * The encoded value of `BeepBlock`, written out.
   *
   * @see {@link BeepBlock} for the schema that checks fields such as `family` and `context`
   * @category models
   */
  export interface Encoded {
    readonly family?: string
    readonly context?: string
    readonly layer?: string
    readonly modules?: ReadonlyArray<string>
  }
}

/**
 * The parts of a package.json the repository's rules read
 *
 * **Details**
 *
 * The parts of a `package.json` the rules read. Everything else in the file is ignored.
 *
 * @see {@link Manifest.Encoded} for fields such as `beep` and `name`
 * @see {@link BeepBlock} for the repository metadata in the `beep` field
 * @category models
 */
export class Manifest extends S.Class<Manifest, { readonly brand: unique symbol }>($I.id("Manifest"))(
  {
    name: S.String.pipe(
      S.annotateKey({ description: "The package's name" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    workspaces: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "The workspace globs: only the repository's root has them" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    scripts: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Commands the workspace provides; no scripts when the field is absent" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    imports: names.pipe(
      S.annotateKey({ description: "The private import aliases of this workspace" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    bin: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Executable names and their entry files" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    exports: names.pipe(
      S.annotateKey({ description: "The export map, entry to target" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    dependencies: names.pipe(
      S.annotateKey({ description: "Run-time dependencies" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    devDependencies: names.pipe(
      S.annotateKey({ description: "Development dependencies" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    peerDependencies: names.pipe(
      S.annotateKey({ description: "Peer dependencies" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    beep: BeepBlock.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  },
  { description: "The parts of a package.json the repository's rules read" }
) {
  /** Decode an already parsed workspace manifest for read-only policy checks. */
  static readonly decodeOption = S.decodeOption(Manifest)

  /** A `package.json`'s text read as its manifest. */
  static readonly FromJson = S.fromJsonString(Manifest).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )

  /** Git pathspecs for the manifests selected by the root workspace globs. */
  static readonly workspacePathspecs = (manifest: Manifest): ReadonlyArray<string> =>
    manifest.workspaces.pipe(
      O.getOrElse(() => []),
      A.map((glob) => `:(glob)${glob}/package.json`)
    )

  /** Dependency names in runtime, development, and peer order, including repeats. */
  static readonly dependencyNames = (manifest: Manifest): ReadonlyArray<string> =>
    A.flatMap([manifest.dependencies, manifest.devDependencies, manifest.peerDependencies], R.keys)
}

export declare namespace Manifest {
  /**
   * The encoded value of `Manifest`, written out.
   *
   * @see {@link Manifest} for the schema that checks fields such as `beep` and `name`
   * @category models
   */
  export interface Encoded {
    readonly beep?: BeepBlock.Encoded
    readonly name?: string
    readonly workspaces?: ReadonlyArray<string>
    readonly scripts?: { readonly [x: string]: string }
    readonly imports?: { readonly [x: string]: unknown }
    readonly bin?: { readonly [x: string]: string }
    readonly exports?: { readonly [x: string]: unknown }
    readonly dependencies?: { readonly [x: string]: unknown }
    readonly devDependencies?: { readonly [x: string]: unknown }
    readonly peerDependencies?: { readonly [x: string]: unknown }
  }
}

/**
 * The recorded count of style findings in a package's own code
 *
 * **Details**
 *
 * A package's `strict-ceiling.json`: the recorded count of the four style findings its own code still has.
 *
 * @see {@link StrictCeiling.Encoded} for fields such as `project` and `own`
 * @category models
 */
export class StrictCeiling extends S.Class<StrictCeiling, { readonly brand: unique symbol }>($I.id("StrictCeiling"))(
  {
    project: S.String.pipe(S.annotateKey({ description: "The tsconfig the count is taken from" })),
    own: S.Array(S.String).pipe(S.annotateKey({ description: "The folders that are the package's own code" })),
    vendored: S.Array(S.String).pipe(S.annotateKey({ description: "Folders inside them that are vendored" })),
    rules: S.Array(S.String).pipe(S.annotateKey({ description: "The rules that are counted" })),
    ceiling: S.Int.pipe(S.annotateKey({ description: "The recorded count: it only ever falls" }))
  },
  { description: "The recorded count of style findings in a package's own code" }
) {
  static readonly FromJson = S.fromJsonString(StrictCeiling).pipe(
    withStatics((codec) => ({
      encodeResult: S.encodeResult(codec)
    }))
  )
}

export declare namespace StrictCeiling {
  /**
   * The encoded value of `StrictCeiling`, written out.
   *
   * @see {@link StrictCeiling} for the schema that checks fields such as `project` and `own`
   * @category models
   */
  export interface Encoded {
    readonly project: string
    readonly own: ReadonlyArray<string>
    readonly vendored: ReadonlyArray<string>
    readonly rules: ReadonlyArray<string>
    readonly ceiling: number
  }
}
