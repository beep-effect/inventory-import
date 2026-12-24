/**
 * One place where the documentation of an export breaks a checked rule.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DocSource, DocTwin } from "@beep/doc-model/DocModel.schema"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A documentation law finding in its source file
 *
 * **Details**
 *
 * A finding names its file, its character offset and the repair its reader can make.
 *
 * @see {@link DocPlace.Encoded} for fields such as `file` and `offset`
 * @category models
 */
export class DocPlace extends S.Opaque<DocPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The source file from the workspace root" })),
    offset: S.Natural.pipe(S.annotateKey({ description: "The character offset in the file" })),
    message: S.String.pipe(S.annotateKey({ description: "What the block must say or change" })),
    key: S.String.pipe(S.annotateKey({ description: "The ledger key, with the tag for a forbidden tag" }))
  }).pipe($I.annotate("DocPlace", { description: "A documentation law finding in its source file" }))
) {}

export declare namespace DocPlace {
  /**
   * The file, offset, repair and ledger key as written.
   *
   * @see {@link DocPlace} for the schema that checks fields such as `file` and `offset`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly offset: number
    readonly message: string
    readonly key: string
  }
}

/**
 * Cached documentation law findings for one package
 *
 * **Details**
 *
 * Cached findings for one package, with every file the law read.
 *
 * @see {@link DocPackageFindings.Encoded} for the `files` and `places` fields
 * @category models
 */
export class DocPackageFindings extends S.Opaque<DocPackageFindings, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.String).pipe(S.annotateKey({ description: "All source files the law read" })),
    places: DocPlace.pipe(S.toEncoded, S.Array, S.annotateKey({ description: "The places that break the law" }))
  }).pipe($I.annotate("DocPackageFindings", { description: "Cached documentation law findings for one package" }))
) {
  static readonly FromJson = S.fromJsonString(DocPackageFindings).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace DocPackageFindings {
  /**
   * The files and findings written to the cache.
   *
   * @see {@link DocPackageFindings} for the schema that checks the `files` and `places` fields
   * @category models
   */
  export interface Encoded {
    readonly files: ReadonlyArray<string>
    readonly places: ReadonlyArray<DocPlace.Encoded>
  }
}

/**
 * The records a package provides as link targets
 *
 * **Details**
 *
 * Identifies a documentation record when resolving a link across package boundaries.
 *
 * @see {@link DocLinkTargets.Encoded} for input fields such as `id` and `moduleName`
 * @category models
 */
export const DocLinkTargets = S.Array(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The identity of the record" })),
    moduleName: S.NonEmptyString.pipe(S.annotateKey({ description: "The module declaring the record" })),
    apiFqn: S.NonEmptyString.pipe(S.annotateKey({ description: "The fully qualified export name" })),
    apiName: S.NonEmptyString.pipe(S.annotateKey({ description: "The name under which it is exported" })),
    localName: S.NonEmptyString.pipe(S.annotateKey({ description: "The name used in its declaration" })),
    source: S.toEncoded(DocSource).pipe(S.annotateKey({ description: "The declaration the target occupies" })),
    twins: DocTwin.pipe(
      S.toEncoded,
      S.Array,
      S.annotateKey({ description: "The declarations folded into this record" })
    )
  })
).pipe($I.annotate("DocLinkTargets", { description: "The records a package provides as link targets" }))

export type DocLinkTargets = typeof DocLinkTargets.Type
export declare namespace DocLinkTargets {
  /**
   * The identities and source ranges written to the package index.
   *
   * @see {@link DocLinkTargets} for the schema that checks input fields such as `id` and `moduleName`
   * @category models
   */
  export type Encoded = ReadonlyArray<{
    readonly id: string
    readonly moduleName: string
    readonly apiFqn: string
    readonly apiName: string
    readonly localName: string
    readonly source: DocSource.Encoded
    readonly twins: ReadonlyArray<DocTwin.Encoded>
  }>
}
