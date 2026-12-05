/**
 * The files of the repository the rules read, as schemas: a workspace's `package.json` and the ceiling file of a
 * package with screens.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The scratchpad's folder, from the root: a workspace package where an idea is tried against the repository's
 * packages. The check, the build and a deploy never read it, and the laws on how code is written (tags, the form of
 * an import, a steady ref) leave it out by this name: they apply when code graduates into a package. Only the law
 * on secrets reads it, since the repository is public (decision "the scratchpad", 2026-11-22).
 *
 * @category models
 */
export const scratchpadFolder = "scratchpad"

/**
 * A family the command makes packages of: a context's layer, a driver, a foundation library, a tool
 *
 * **Details**
 *
 * The families `create-package` makes a package of: each repeats, so a second package of it is ordinary.
 *
 * @category models
 */
// literal-case: the beep.family words people write in each package.json
export const Family = LiteralKit(["context", "drivers", "foundation", "tooling", "ui-system"]).pipe(
  $I.annotate("Family", {
    description: "A family the command makes packages of: a context's layer, a driver, a foundation library, a tool"
  })
)
export type Family = typeof Family.Type
/** The encoded value of `Family`, written out. */
export declare namespace Family {
  /**
   * The encoded form accepted by the `Family` schema.
   *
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
 * @category models
 */
// literal-case: the beep.family words people write in each package.json
export const Singleton = LiteralKit(["kernel", "infra", "ontology", "web-kit"]).pipe(
  $I.annotate("Singleton", { description: "A family with one package, which the command makes none of" })
)
export type Singleton = typeof Singleton.Type
/** The encoded value of `Singleton`, written out. */
export declare namespace Singleton {
  /**
   * The encoded form accepted by the `Singleton` schema.
   *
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
/** The encoded value of `FamilyName`, written out. */
export declare namespace FamilyName {
  /**
   * The encoded form accepted by the `FamilyName` schema.
   *
   * @category models
   */
  export type Encoded = Family.Encoded | Singleton.Encoded | "app"
}

/**
 * A layer of a context: contract, domain, host or web
 *
 * **Details**
 *
 * The four layers of a context, as a context package's `beep.layer` names them.
 *
 * @category models
 */
// literal-case: the beep.layer words people write in each package.json, the context folder names too
export const ContextLayer = LiteralKit(["contract", "domain", "host", "web"]).pipe(
  $I.annotate("ContextLayer", { description: "A layer of a context: contract, domain, host or web" })
)
export type ContextLayer = typeof ContextLayer.Type
/** The encoded value of `ContextLayer`, written out. */
export declare namespace ContextLayer {
  /**
   * The encoded form accepted by the `ContextLayer` schema.
   *
   * @category models
   */
  export type Encoded = "contract" | "domain" | "host" | "web"
}

/**
 * A layer of a ui-system package: review or library
 *
 * **Details**
 *
 * The layers of a ui-system package, as the two there are name them: the review kit takes endings, and `ui` is a
 * library (`layerOf` in `Laws/Kinds.schema.ts`).
 *
 * @category models
 */
// literal-case: the beep.layer words people write in each package.json
export const UiSystemLayer = LiteralKit(["review", "library"]).pipe(
  $I.annotate("UiSystemLayer", { description: "A layer of a ui-system package: review or library" })
)
export type UiSystemLayer = typeof UiSystemLayer.Type
/** The encoded value of `UiSystemLayer`, written out. */
export declare namespace UiSystemLayer {
  /**
   * The encoded form accepted by the `UiSystemLayer` schema, with `brand`.
   *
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
      S.annotateKey({ description: "contract, domain, host or web of a context; review or library of ui-system" }),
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
  /** Dependency names in runtime, development, and peer order, including repeats. */
  static readonly dependencyNames = (manifest: Manifest): ReadonlyArray<string> =>
    A.flatMap([manifest.dependencies, manifest.devDependencies, manifest.peerDependencies], R.keys)
}

export declare namespace Manifest {
  /**
   * The encoded value of `Manifest`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly beep?: BeepBlock.Encoded
    readonly name?: string
    readonly workspaces?: ReadonlyArray<string>
    readonly scripts?: { readonly [x: string]: string }
    readonly imports?: { readonly [x: string]: unknown }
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
) {}

export declare namespace StrictCeiling {
  /**
   * The encoded value of `StrictCeiling`, written out.
   *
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
