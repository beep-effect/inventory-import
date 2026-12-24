/**
 * What `vendor alchemy ceiling` reads and says: the blocks of Alchemy the code imports, the release of a package npm
 * serves, and each block missing from that release.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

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
 * @see {@link AlchemyBlock.Encoded} for fields such as `module` and `path`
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
   * @see {@link AlchemyBlock} for the schema that checks fields such as `module` and `path`
   * @category models
   */
  export interface Encoded {
    readonly module: string
    readonly path: ReadonlyArray<string>
    readonly files: ReadonlyArray<string>
  }
}

/**
 * Where npm serves one version's tarball, and its hash
 *
 * **Details**
 *
 * What one version of a package on npm says of its tarball.
 *
 * @see {@link NpmDist.Encoded} for the `tarball` and `integrity` fields
 * @category models
 */
export class NpmDist extends S.Class<NpmDist, { readonly brand: unique symbol }>($I.id("NpmDist"))(
  {
    tarball: text("The address of the version's tarball"),
    integrity: text("The tarball's hash, `sha512-` and its base64")
  },
  { description: "Where npm serves one version's tarball, and its hash" }
) {}

export declare namespace NpmDist {
  /**
   * `NpmDist` as it is written.
   *
   * @see {@link NpmDist} for the schema that checks the `tarball` and `integrity` fields
   * @category models
   */
  export interface Encoded {
    readonly tarball: string
    readonly integrity: string
  }
}

/**
 * One version of a package, as npm lists it
 *
 * **Details**
 *
 * One version of a package as npm lists it, the part read.
 *
 * @see {@link NpmVersion.Encoded} for the `dist` field
 * @see {@link NpmDist} for the distribution data in `dist`
 * @category models
 */
export class NpmVersion extends S.Class<NpmVersion, { readonly brand: unique symbol }>($I.id("NpmVersion"))(
  { dist: NpmDist.pipe(S.annotateKey({ description: "Its tarball" })) },
  { description: "One version of a package, as npm lists it" }
) {}

export declare namespace NpmVersion {
  /**
   * `NpmVersion` as it is written.
   *
   * @see {@link NpmVersion} for the schema that checks the `dist` field
   * @category models
   */
  export interface Encoded {
    readonly dist: NpmDist.Encoded
  }
}

/**
 * A package as npm's registry lists it
 *
 * **Details**
 *
 * A package as npm's registry answers for it (its packument), the part read: its tags and versions.
 *
 * @see {@link NpmPackument.Encoded} for the `dist-tags` and `versions` fields
 * @see {@link NpmVersion} for the record stored for each version
 * @category models
 */
export class NpmPackument extends S.Class<NpmPackument, { readonly brand: unique symbol }>($I.id("NpmPackument"))(
  {
    "dist-tags": S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Each tag and the version it names; `latest` is the newest release" })
    ),
    versions: S.Record(S.String, NpmVersion).pipe(S.annotateKey({ description: "Every version published" }))
  },
  { description: "A package as npm's registry lists it" }
) {
  static readonly FromJson = S.fromJsonString(NpmPackument).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace NpmPackument {
  /**
   * `NpmPackument` as it is written.
   *
   * @see {@link NpmPackument} for the schema that checks the `dist-tags` and `versions` fields
   * @category models
   */
  export interface Encoded {
    readonly "dist-tags": { readonly [tag: string]: string }
    readonly versions: { readonly [version: string]: NpmVersion.Encoded }
  }
}

/**
 * One release of an Alchemy package the code's blocks are read against
 *
 * **Details**
 *
 * One release of a package the ceiling is read against: npm's newest, or the build kept in `vendor/alchemy`.
 *
 * @see {@link AlchemyRelease.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class AlchemyRelease extends S.Class<AlchemyRelease, { readonly brand: unique symbol }>($I.id("AlchemyRelease"))(
  {
    name: text("The package's name"),
    version: text("The version read"),
    from: text("Where it was read: npm's address, or the file kept")
  },
  { description: "One release of an Alchemy package the code's blocks are read against" }
) {}

export declare namespace AlchemyRelease {
  /**
   * `AlchemyRelease` as it is written.
   *
   * @see {@link AlchemyRelease} for the schema that checks fields such as `name` and `version`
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
 * @see {@link BlockMissing.Encoded} for the input alternatives `"NoModule"` and `"NoName"`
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
   * @see {@link BlockMissing} for the schema that distinguishes the cases `"NoModule"` and `"NoName"`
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
 * {@link AlchemyBlock} identifies the block and {@link BlockMissing} describes what the release lacks.
 *
 * @see {@link CeilingGap.Encoded} for fields such as `block` and `missing`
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
   * @see {@link CeilingGap} for the schema that checks fields such as `block` and `missing`
   * @category models
   */
  export interface Encoded {
    readonly block: AlchemyBlock.Encoded
    readonly missing: BlockMissing.Encoded
    readonly at: string
  }
}
