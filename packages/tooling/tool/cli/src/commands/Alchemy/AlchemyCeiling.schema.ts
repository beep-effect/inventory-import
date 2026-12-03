/**
 * What `vendor alchemy ceiling` reads and says: the blocks of Alchemy the code imports, the release of a package npm
 * serves, and each block that release does not hold (goals/reference-grade, step 12).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Alchemy/AlchemyCeiling.schema")

const text = (description: string) => S.String.pipe(S.annotateKey({ description }))

/**
 * One block of Alchemy the code imports: the module it comes from, the names read in it (outermost first: `Decision`
 * for `Domain.Decision`, then `make` when `Decision` is itself a module), and the files that import it.
 *
 * @category schemas
 */
export class AlchemyBlock extends S.Class<AlchemyBlock, { readonly brand: unique symbol }>($I`AlchemyBlock`)(
  {
    module: text("The specifier imported, `@alchemy.run/domain/Story` or `alchemy`"),
    path: S.Array(S.String).pipe(
      S.annotateKey({ description: "The names read in the module, outermost first; none for the module alone" })
    ),
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files that import it, from the root" }))
  },
  $I.annote("AlchemyBlock", { description: "One block of Alchemy the code imports" })
) {}

/** `AlchemyBlock` as it is written. */
export declare namespace AlchemyBlock {
  export interface Encoded {
    readonly module: string
    readonly path: ReadonlyArray<string>
    readonly files: ReadonlyArray<string>
  }
}

/**
 * What one version of a package on npm says of its tarball.
 *
 * @category schemas
 */
export class NpmDist extends S.Class<NpmDist, { readonly brand: unique symbol }>($I`NpmDist`)(
  {
    tarball: text("The address of the version's tarball"),
    integrity: text("The tarball's hash, `sha512-` and its base64")
  },
  $I.annote("NpmDist", { description: "Where npm serves one version's tarball, and its hash" })
) {}

/** `NpmDist` as it is written. */
export declare namespace NpmDist {
  export interface Encoded {
    readonly tarball: string
    readonly integrity: string
  }
}

/**
 * One version of a package as npm lists it, the part read.
 *
 * @category schemas
 */
export class NpmVersion extends S.Class<NpmVersion, { readonly brand: unique symbol }>($I`NpmVersion`)(
  { dist: NpmDist.pipe(S.annotateKey({ description: "Its tarball" })) },
  $I.annote("NpmVersion", { description: "One version of a package, as npm lists it" })
) {}

/** `NpmVersion` as it is written. */
export declare namespace NpmVersion {
  export interface Encoded {
    readonly dist: NpmDist.Encoded
  }
}

/**
 * A package as npm's registry answers for it (its packument), the part read: its tags, its versions and when each
 * was published.
 *
 * @category schemas
 */
export class NpmPackument extends S.Class<NpmPackument, { readonly brand: unique symbol }>($I`NpmPackument`)(
  {
    "dist-tags": S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Each tag and the version it names; `latest` is the newest release" })
    ),
    versions: S.Record(S.String, NpmVersion).pipe(S.annotateKey({ description: "Every version published" })),
    time: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "When each version was published" }),
      S.optionalKey
    )
  },
  $I.annote("NpmPackument", { description: "A package as npm's registry lists it" })
) {}

/** `NpmPackument` as it is written. */
export declare namespace NpmPackument {
  export interface Encoded {
    readonly "dist-tags": { readonly [tag: string]: string }
    readonly versions: { readonly [version: string]: NpmVersion.Encoded }
    readonly time?: { readonly [version: string]: string }
  }
}

/**
 * One release of a package the ceiling is read against: npm's newest, or the build kept in `vendor/alchemy`.
 *
 * @category schemas
 */
export class AlchemyRelease extends S.Class<AlchemyRelease, { readonly brand: unique symbol }>($I`AlchemyRelease`)(
  {
    name: text("The package's name"),
    version: text("The version read"),
    from: text("Where it was read: npm's address, or the file kept")
  },
  $I.annote("AlchemyRelease", { description: "One release of an Alchemy package the code's blocks are read against" })
) {}

/** `AlchemyRelease` as it is written. */
export declare namespace AlchemyRelease {
  export interface Encoded {
    readonly name: string
    readonly version: string
    readonly from: string
  }
}

/**
 * Why a release does not hold a block: its exports open no such module, or the module has no such name.
 *
 * @category schemas
 */
export const BlockMissing = LiteralKit(["no-module", "no-name"]).pipe(
  $I.annoteSchema("BlockMissing", { description: "Why a release does not hold a block the code imports" })
)

/** The decoded value of `BlockMissing`. */
export type BlockMissing = typeof BlockMissing.Type

/** `BlockMissing` as it is written. */
export declare namespace BlockMissing {
  export type Encoded = "no-module" | "no-name"
}

/**
 * One block a release does not hold, and the name it stops at.
 *
 * @category schemas
 */
export class CeilingGap extends S.Class<CeilingGap, { readonly brand: unique symbol }>($I`CeilingGap`)(
  {
    block: AlchemyBlock.pipe(S.annotateKey({ description: "The block the code imports" })),
    missing: BlockMissing.pipe(S.annotateKey({ description: "Why the release does not hold it" })),
    at: text("The module, or the name, the release has not")
  },
  $I.annote("CeilingGap", { description: "One block of Alchemy a release does not hold" })
) {}

/** `CeilingGap` as it is written. */
export declare namespace CeilingGap {
  export interface Encoded {
    readonly block: AlchemyBlock.Encoded
    readonly missing: BlockMissing.Encoded
    readonly at: string
  }
}
