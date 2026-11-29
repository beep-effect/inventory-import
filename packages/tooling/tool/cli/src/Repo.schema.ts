/**
 * The files of the repository the rules read, as schemas: a workspace's `package.json` and the ceiling file of a
 * package with screens.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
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
    family: S.optionalKey(S.String).pipe(S.annotateKey({ description: "foundation, drivers, kernel, context, ..." })),
    context: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The bounded context of a context package" })),
    layer: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "contract, domain, host or web of a context; review or library of ui-system" })
    )
  },
  $I.annote("BeepBlock", { description: "A workspace's family, and for a context package its context and layer" })
) {}

/** The encoded value of `BeepBlock`, written out. */
export declare namespace BeepBlock {
  export interface Encoded {
    readonly family?: string
    readonly context?: string
    readonly layer?: string
  }
}

/**
 * The parts of a `package.json` the rules read. Everything else in the file is ignored.
 *
 * @category schemas
 */
export class Manifest extends S.Class<Manifest, { readonly brand: unique symbol }>($I`Manifest`)(
  {
    name: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The package's name" })),
    workspaces: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "The workspace globs: only the repository's root has them" })
    ),
    scripts: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Commands the workspace provides; no scripts when the field is absent" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    exports: S.optionalKey(names).pipe(S.annotateKey({ description: "The export map, entry to target" })),
    dependencies: S.optionalKey(names).pipe(S.annotateKey({ description: "Run-time dependencies" })),
    devDependencies: S.optionalKey(names).pipe(S.annotateKey({ description: "Development dependencies" })),
    peerDependencies: S.optionalKey(names).pipe(S.annotateKey({ description: "Peer dependencies" })),
    beep: S.optionalKey(BeepBlock).pipe(S.annotateKey({ description: "What kind of package this is" }))
  },
  $I.annote("Manifest", { description: "The parts of a package.json the repository's rules read" })
) {}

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
