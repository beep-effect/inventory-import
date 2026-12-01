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

import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("Repo.schema")

/**
 * The scratchpad's folder, from the root: a workspace package where an idea is tried against the repository's
 * packages. The check, the build and a deploy never read it, and the laws on how code is written (tags, the form of
 * an import, a steady ref) leave it out by this name: they apply when code graduates into a package. Only the law
 * on secrets reads it, since the repository is public (decision "the scratchpad", 2026-11-22).
 *
 * @category models
 */
export const scratchpadFolder = "scratchpad"

const names = S.Record(S.String, S.Unknown)

/**
 * The `beep` block of a workspace's `package.json`: what kind of package it is, for the boundaries rule.
 *
 * @category schemas
 */
export class BeepBlock extends S.Class<BeepBlock, { readonly brand: unique symbol }>($I`BeepBlock`)(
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
  $I.annote("BeepBlock", {
    description: "A workspace's family, for a context package its context and layer, and its module folders"
  })
) {}

/** The encoded value of `BeepBlock`, written out. */
export declare namespace BeepBlock {
  export interface Encoded {
    readonly family?: string
    readonly context?: string
    readonly layer?: string
    readonly modules?: ReadonlyArray<string>
  }
}

/**
 * The parts of a `package.json` the rules read. Everything else in the file is ignored.
 *
 * @category schemas
 */
export class Manifest extends S.Class<Manifest, { readonly brand: unique symbol }>($I`Manifest`)(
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
  $I.annote("Manifest", { description: "The parts of a package.json the repository's rules read" })
) {
  /** Dependency names in runtime, development, and peer order, including repeats. */
  static readonly dependencyNames = (manifest: Manifest): ReadonlyArray<string> =>
    A.flatMap([manifest.dependencies, manifest.devDependencies, manifest.peerDependencies], R.keys)
}

/** The encoded value of `Manifest`, written out. */
export declare namespace Manifest {
  export interface Encoded {
    readonly beep?: BeepBlock.Encoded
    readonly name?: string
    readonly workspaces?: ReadonlyArray<string>
    readonly scripts?: { readonly [x: string]: string }
    readonly exports?: { readonly [x: string]: unknown }
    readonly dependencies?: { readonly [x: string]: unknown }
    readonly devDependencies?: { readonly [x: string]: unknown }
    readonly peerDependencies?: { readonly [x: string]: unknown }
  }
}

/**
 * A package's `strict-ceiling.json`: the recorded count of the four style findings its own code still has.
 *
 * @category schemas
 */
export class StrictCeiling extends S.Class<StrictCeiling, { readonly brand: unique symbol }>($I`StrictCeiling`)(
  {
    project: S.String.pipe(S.annotateKey({ description: "The tsconfig the count is taken from" })),
    own: S.Array(S.String).pipe(S.annotateKey({ description: "The folders that are the package's own code" })),
    vendored: S.Array(S.String).pipe(S.annotateKey({ description: "Folders inside them that are vendored" })),
    rules: S.Array(S.String).pipe(S.annotateKey({ description: "The rules that are counted" })),
    ceiling: S.Int.pipe(S.annotateKey({ description: "The recorded count: it only ever falls" }))
  },
  $I.annote("StrictCeiling", { description: "The recorded count of style findings in a package's own code" })
) {}

/** The encoded value of `StrictCeiling`, written out. */
export declare namespace StrictCeiling {
  export interface Encoded {
    readonly project: string
    readonly own: ReadonlyArray<string>
    readonly vendored: ReadonlyArray<string>
    readonly rules: ReadonlyArray<string>
    readonly ceiling: number
  }
}
