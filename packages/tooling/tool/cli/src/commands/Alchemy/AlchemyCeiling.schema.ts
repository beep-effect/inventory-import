/**
 * What `vendor alchemy ceiling` reads and says: the blocks of Alchemy the code imports, the release installed in
 * `node_modules`, and each block missing from that release.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

const text = (description: string) => S.String.pipe(S.annotateKey({ description }))

/**
 * One block of Alchemy the code imports
 *
 * **Details**
 *
 * One block of Alchemy the code imports: the module it comes from, the names read in it (outermost first: `Decision`
 * for `Domain.Decision`, then `make` when `Decision` is itself a module), and the files that import it.
 *
 * @category models
 */
export class AlchemyBlock extends S.Class<AlchemyBlock, { readonly brand: unique symbol }>($I.id("AlchemyBlock"))(
  {
    module: text("The specifier imported, `@alchemy.run/domain/Story` or `alchemy`"),
    path: S.Array(S.String).pipe(
      S.annotateKey({ description: "The names read in the module, outermost first; none for the module alone" })
    ),
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files that import it, from the root" }))
  },
  { description: "One block of Alchemy the code imports" }
) {}

export declare namespace AlchemyBlock {
  /**
   * `AlchemyBlock` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly module: string
    readonly path: ReadonlyArray<string>
    readonly files: ReadonlyArray<string>
  }
}

/**
 * One release of an Alchemy package the code's blocks are read against
 *
 * **Details**
 *
 * One release of a package the ceiling is read against: the copy installed in the root's `node_modules`.
 *
 * @category models
 */
export class AlchemyRelease extends S.Class<AlchemyRelease, { readonly brand: unique symbol }>($I.id("AlchemyRelease"))(
  {
    name: text("The package's name"),
    version: text("The version read"),
    from: text("Where it was read: the installed package's folder")
  },
  { description: "One release of an Alchemy package the code's blocks are read against" }
) {}

export declare namespace AlchemyRelease {
  /**
   * `AlchemyRelease` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
    readonly from: string
  }
}

/**
 * Why a release does not hold a block the code imports
 *
 * **Details**
 *
 * Why a release does not hold a block: its exports open no such module, or the module has no such name.
 *
 * @category models
 */
export const BlockMissing = LiteralKit(["NoModule", "NoName"]).pipe(
  $I.annotate("BlockMissing", { description: "Why a release does not hold a block the code imports" })
)

export type BlockMissing = typeof BlockMissing.Type

export declare namespace BlockMissing {
  /**
   * `BlockMissing` as it is written.
   *
   * @category models
   */
  export type Encoded = "NoModule" | "NoName"
}

/**
 * One block of Alchemy a release does not hold
 *
 * **Details**
 *
 * One block a release does not hold, and the name it stops at.
 *
 * @category models
 */
export class CeilingGap extends S.Class<CeilingGap, { readonly brand: unique symbol }>($I.id("CeilingGap"))(
  {
    block: AlchemyBlock.pipe(S.annotateKey({ description: "The block the code imports" })),
    missing: BlockMissing.pipe(S.annotateKey({ description: "Why the release does not hold it" })),
    at: text("The module, or the name, the release has not")
  },
  { description: "One block of Alchemy a release does not hold" }
) {}

export declare namespace CeilingGap {
  /**
   * `CeilingGap` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly block: AlchemyBlock.Encoded
    readonly missing: BlockMissing.Encoded
    readonly at: string
  }
}
