/**
 * A vendored package's `vendor.json`: where its files came from and what each must still hash to.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

const PatchReason = S.Unknown.pipe(
  S.annotateKey({ description: "Why the file differs from upstream" }),
  S.optionalKey,
  S.decodeTo(
    S.Option(S.NonEmptyString),
    SchemaTransformation.transformOptional({
      decode: (reason) => O.some(O.flatMap(reason, S.decodeUnknownOption(S.NonEmptyString))),
      encode: O.flatten
    })
  )
)

/**
 * A deliberate change to a vendored source file, with its reason
 *
 * **Details**
 *
 * A deliberate change to a vendored source file. `reason` is read as written, so a record without one can be named.
 *
 * @category models
 */
export class VendorPatch extends S.Class<VendorPatch, { readonly brand: unique symbol }>($I.id("VendorPatch"))(
  { reason: PatchReason },
  { description: "A deliberate change to a vendored source file, with its reason" }
) {}
export declare namespace VendorPatch {
  /**
   * `VendorPatch` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly reason?: unknown
  }
}

/**
 * One vendored file and the hashes it is held to
 *
 * **Details**
 *
 * One vendored file.
 *
 * @category models
 */
export class VendorFile extends S.Class<VendorFile, { readonly brand: unique symbol }>($I.id("VendorFile"))(
  {
    path: S.String.pipe(S.annotateKey({ description: "The file's path inside the package" })),
    sourceSha256: S.String.pipe(S.annotateKey({ description: "The SHA-256 of the upstream file" })),
    sha256: S.String.pipe(S.annotateKey({ description: "The SHA-256 of the file here, without its first line" })),
    rewrites: S.Array(S.Unknown).pipe(S.annotateKey({ description: "The import rewrites applied to a test file" })),
    patches: VendorPatch.pipe(
      S.Array,
      S.annotateKey({ description: "The deliberate patches applied to a source file" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  },
  { description: "One vendored file and the hashes it is held to" }
) {}
export declare namespace VendorFile {
  /**
   * `VendorFile` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly sourceSha256: string
    readonly sha256: string
    readonly rewrites: ReadonlyArray<unknown>
    readonly patches?: ReadonlyArray<VendorPatch.Encoded>
  }
}

/**
 * The repository, commit and folder a package was vendored from
 *
 * **Details**
 *
 * Where a vendored package was copied from.
 *
 * @category models
 */
export class VendorSource extends S.Class<VendorSource, { readonly brand: unique symbol }>($I.id("VendorSource"))(
  {
    repository: S.String.pipe(S.annotateKey({ description: "The repository's name" })),
    commit: S.String.pipe(S.annotateKey({ description: "The commit the files were copied at" })),
    path: S.String.pipe(S.annotateKey({ description: "The package's folder in that repository" })),
    license: S.String.pipe(S.annotateKey({ description: "The licence the files are under" }))
  },
  { description: "The repository, commit and folder a package was vendored from" }
) {}
export declare namespace VendorSource {
  /**
   * `VendorSource` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly commit: string
    readonly path: string
    readonly license: string
  }
}

/**
 * A vendored package's record: its source and each file's hashes
 *
 * **Details**
 *
 * A whole `vendor.json`.
 *
 * @category models
 */
export class VendorRecord extends S.Class<VendorRecord, { readonly brand: unique symbol }>($I.id("VendorRecord"))(
  {
    source: VendorSource.pipe(S.annotateKey({ description: "Where the files came from" })),
    exports: S.Json.pipe(S.annotateKey({ description: "The export map the package must still have" })),
    files: S.Array(VendorFile).pipe(S.annotateKey({ description: "Every vendored file" })),
    local: S.Array(S.String).pipe(S.annotateKey({ description: "Files written here, not copied" }))
  },
  { description: "A vendored package's record: its source and each file's hashes" }
) {
  static readonly FromJson = S.fromJsonString(VendorRecord).pipe(
    withStatics((codec) => ({
      encodeResult: S.encodeResult(codec)
    }))
  )
}
/** `VendorRecord` on the wire. */
export declare namespace VendorRecord {
  /**
   * `VendorRecord` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly source: VendorSource.Encoded
    readonly exports: S.Json
    readonly files: ReadonlyArray<VendorFile.Encoded>
    readonly local: ReadonlyArray<string>
  }
}

/**
 * A package.json read for its export map alone
 *
 * **Details**
 *
 * The export map of a `package.json`, kept as it is written so its key order can be compared.
 *
 * @category models
 */
export class ExportsOnly extends S.Opaque<ExportsOnly, { readonly brand: unique symbol }>()(
  S.Struct({
    exports: S.OptionFromOptionalKey(S.Json).pipe(
      S.annotateKey({ description: "The export map as written, or none when the package.json has no exports key" })
    )
  }).pipe($I.annotate("ExportsOnly", { description: "A package.json read for its export map alone" }))
) {}
export declare namespace ExportsOnly {
  /**
   * `ExportsOnly` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly exports?: S.Json
  }
}
