/**
 * A vendored package's `vendor.json`: where its files came from and what each must still hash to.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

const PatchReason = S.Unknown.pipe(
  S.annotateKey({ description: "Why the file differs from upstream" }),
  S.optionalKey,
  S.decodeTo(
    S.Option(S.NonEmptyString),
    SchemaTransformation.transformOptional({
      decode: (reason) => reason.pipe(O.flatMap(S.decodeUnknownOption(S.NonEmptyString)), O.some),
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
 * @see {@link VendorPatch.Encoded} for the `reason` field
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
   * @see {@link VendorPatch} for the schema that checks the `reason` field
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
 * @see {@link VendorFile.Encoded} for fields such as `path` and `sourceSha256`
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
   * @see {@link VendorFile} for the schema that checks fields such as `path` and `sourceSha256`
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
 * @see {@link VendorSource.Encoded} for fields such as `repository` and `commit`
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
   * @see {@link VendorSource} for the schema that checks fields such as `repository` and `commit`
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
 * @see {@link VendorRecord.Encoded} for fields such as `source` and `exports`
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
export declare namespace VendorRecord {
  /**
   * `VendorRecord` on the wire.
   *
   * @see {@link VendorRecord} for the schema that checks fields such as `source` and `exports`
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
 * One deliberate replacement in one vendored file
 *
 * **Details**
 *
 * `from` is exact text and `to` replaces its first occurrence. A file's patches apply in the order they are listed,
 * each to the text the one before it left, so a later patch may replace text an earlier one wrote.
 *
 * @see {@link SourcePatch.Encoded} for fields such as `pkg` and `file`
 * @category models
 */
export class SourcePatch extends S.Opaque<SourcePatch, { readonly brand: unique symbol }>()(
  S.Struct({
    pkg: S.String.pipe(S.annotateKey({ description: "The kit package that holds the file" })),
    file: S.String.pipe(S.annotateKey({ description: "The file, from the package's folder" })),
    from: S.String.pipe(S.annotateKey({ description: "The exact text the patch replaces" })),
    to: S.String.pipe(S.annotateKey({ description: "The text that replaces it" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why the file differs from upstream" }))
  }).pipe($I.annotate("SourcePatch", { description: "One deliberate replacement in one vendored file" }))
) {
  /**
   * Applies `patches` to `text` in order, each to the text the one before it left. Fails with the first patch whose
   * `from` is not in the text it is given.
   */
  static readonly applyAll: {
    /**
     * Data-last applies the patches to the text it is later given.
     *
     * **Example** (Patching one file's text)
     *
     * ```ts
     * import { SourcePatch } from "./Vendor.schema.ts"
     *
     * const patch = SourcePatch.make({ pkg: "@beep/schema", file: "src/A.ts", from: "a", to: "b", reason: "Shown" })
     * SourcePatch.applyAll([patch])("a\n")
     * ```
     */
    (patches: ReadonlyArray<SourcePatch>): (text: string) => Result.Result<string, SourcePatch>
    /**
     * Data-first applies the patches to the given text.
     *
     * **Example** (A later patch replacing what an earlier one wrote)
     *
     * ```ts
     * import { SourcePatch } from "./Vendor.schema.ts"
     *
     * const first = SourcePatch.make({ pkg: "@beep/schema", file: "src/A.ts", from: "a", to: "b", reason: "Shown" })
     * const second = SourcePatch.make({ pkg: "@beep/schema", file: "src/A.ts", from: "b", to: "c", reason: "Shown" })
     * SourcePatch.applyAll("a\n", [first, second])
     * ```
     */
    (text: string, patches: ReadonlyArray<SourcePatch>): Result.Result<string, SourcePatch>
  } = dual(2, (text: string, patches: ReadonlyArray<SourcePatch>): Result.Result<string, SourcePatch> => {
    const start: Result.Result<string, SourcePatch> = Result.succeed(text)
    return A.reduce(patches, start, (so, patch) => {
      const { from: replaced, to: written } = patch
      // A `$` in the written text is literal: String.prototype.replace would read "$`" and "$'" as the text around the match.
      const literal = Str.replaceAll("$", "$$$$")(written)
      return Result.flatMap(so, (now) =>
        Str.includes(replaced)(now) ? Result.succeed(Str.replace(replaced, literal)(now)) : Result.fail(patch)
      )
    })
  })
}
export declare namespace SourcePatch {
  /**
   * `SourcePatch` on the wire.
   *
   * @see {@link SourcePatch} for the schema that checks fields such as `pkg` and `file`
   * @category models
   */
  export interface Encoded {
    readonly pkg: string
    readonly file: string
    readonly from: string
    readonly to: string
    readonly reason: string
  }
}

/**
 * A package.json read for its export map alone
 *
 * **Details**
 *
 * The export map of a `package.json`, kept as it is written so its key order can be compared.
 *
 * @see {@link ExportsOnly.Encoded} for the `exports` field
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
   * @see {@link ExportsOnly} for the schema that checks the `exports` field
   * @category models
   */
  export interface Encoded {
    readonly exports?: S.Json
  }
}
