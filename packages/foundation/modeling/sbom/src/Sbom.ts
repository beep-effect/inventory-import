/**
 * The emitter facade.
 *
 * **Details**
 *
 * `generate` and `toJson` are plain total functions: the model is owned, so there is no third-party serializer whose
 * failure they would need to surface. Only `write` has an error channel, and it is the filesystem's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, identity } from "effect/Function"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

import { BOM_FORMAT, Component, SPEC_VERSION, SbomDocument, SbomMetadata, documentJson } from "./SbomDocument.ts"
import { admission } from "./internal/admission.ts"
import { $I } from "./internal/identity.ts"

/**
 * Input to Sbom.generate.
 *
 * **Details**
 *
 * Defines the root, dependencies and metadata used to assemble an SBOM with `Sbom.generate`.
 *
 * **Gotchas**
 *
 * `root` is a suspended `Component`. Annotating `Component` directly would rebuild it to its underlying struct and drop
 * the opaque `Component` type; the suspend keeps the decoded root an admitted `Component`, which `Sbom.generate` relies
 * on.
 *
 * **Example** (Decode the root and dependency input)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { SbomInput } from "@beep/sbom/Sbom"
 *
 * const input = await Effect.runPromise(
 *   SbomInput.decodeEffect({
 *     root: { type: "application", name: "app" },
 *     components: []
 *   })
 * )
 * input.root.name // => "app"
 * ```
 *
 * @see {@link SbomInput.Encoded} for fields such as `root` and `components`
 * @see {@link Component} for the component records included in the document
 * @see {@link Sbom.generate} for how to generate a document from these inputs
 * @category models
 */
export class SbomInput extends S.Opaque<SbomInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The component the BOM is about. */
    root: S.suspend((): typeof Component => Component).pipe(
      S.annotateKey({ description: "The component the BOM is about." })
    ),
    /** Its dependencies, in any order — the document sorts them. */
    components: S.Array(Component).pipe(
      S.annotateKey({ description: "Its dependencies, in any order — the document sorts them." })
    ),
    /** Document metadata. `root` is threaded onto it automatically. */
    metadata: S.optionalKey(SbomMetadata).pipe(
      S.annotateKey({
        description: "Document metadata. `root` is threaded onto it automatically."
      })
    )
  }).pipe($I.annotate("SbomInput", { description: "Input to Sbom.generate." }))
) {
  static readonly is = S.is(SbomInput)
  static readonly decodeEffect = S.decodeEffect(SbomInput)
  static readonly encodeEffect = S.encodeEffect(SbomInput)
  static readonly equivalence = S.toEquivalence(SbomInput)
}

export declare namespace SbomInput {
  /**
   * `SbomInput` as it is encoded.
   *
   * @see {@link SbomInput} for the schema that checks fields such as `root` and `components`
   * @category models
   */
  export interface Encoded {
    readonly root: Component.Encoded
    readonly components: ReadonlyArray<Component.Encoded>
    readonly metadata?: SbomMetadata.Encoded
  }

  /**
   * The admitted field values `Sbom.generate` takes: a root and components already built by `Component.make` (or
   * decoded), and optional `SbomMetadata`. Unlike `SbomInput.Encoded`, nothing here can fail validation again.
   *
   * @category models
   */
  export interface Admitted {
    readonly root: Component
    readonly components: ReadonlyArray<Component>
    readonly metadata?: SbomMetadata
  }
}

/**
 * Options for Sbom.toJson.
 *
 * **Details**
 *
 * Controls the JSON indentation used by `Sbom.toJson`.
 *
 * **Example** (Choose compact JSON indentation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { SbomJsonOptions } from "@beep/sbom/Sbom"
 *
 * const options = await Effect.runPromise(SbomJsonOptions.decodeEffect({ space: 0 }))
 * options.space // => 0
 * ```
 *
 * @see {@link SbomJsonOptions.Encoded} for the `space` field
 * @see {@link Sbom.toJson} for how to serialize a document with these options
 * @category models
 */
export class SbomJsonOptions extends S.Opaque<SbomJsonOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** `JSON.stringify` indentation. Defaults to `2`; `0` emits one line. */
    space: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "JSON.stringify indentation. Defaults to 2; 0 emits one line."
      })
    )
  }).pipe($I.annotate("SbomJsonOptions", { description: "Options for Sbom.toJson." }))
) {
  static readonly is = S.is(SbomJsonOptions)
  static readonly decodeEffect = S.decodeEffect(SbomJsonOptions)
  static readonly encodeEffect = S.encodeEffect(SbomJsonOptions)
  static readonly equivalence = S.toEquivalence(SbomJsonOptions)
}

export declare namespace SbomJsonOptions {
  /**
   * `SbomJsonOptions` as it is encoded.
   *
   * @see {@link SbomJsonOptions} for the schema that checks the `space` field
   * @category models
   */
  export interface Encoded {
    readonly space?: number
  }
}

/**
 * Raised when a BOM cannot be written to disk.
 *
 * **Details**
 *
 * The package's **only** error, and it is the filesystem's rather than the emitter's — assembling and serializing a
 * document cannot fail.
 *
 * **Example** (Identify a failed output path)
 *
 * ```ts
 * import { SbomWriteError } from "@beep/sbom/Sbom"
 *
 * const error = SbomWriteError.make({ path: "bom.json", cause: new Error("Read-only filesystem") })
 * error.message // => "Failed to write the SBOM to bom.json"
 * ```
 *
 * @see {@link SbomWriteError.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class SbomWriteError extends S.TaggedError<SbomWriteError, { readonly brand: unique symbol }>(
  $I.id("SbomWriteError")
)(
  "SbomWriteError",
  {
    /** The path that could not be written. */
    path: S.String.pipe(S.annotateKey({ description: "The path that could not be written." })),
    /** The underlying failure, preserved structurally. */
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." }))
  },
  {
    description: "Raised when a BOM cannot be written to disk."
  }
) {
  static readonly is = S.is(SbomWriteError)
  static readonly decodeEffect = S.decodeEffect(SbomWriteError)
  static readonly encodeEffect = S.encodeEffect(SbomWriteError)
  static readonly equivalence = S.toEquivalence(SbomWriteError)

  /**
   * Describes the output path whose write failed.
   *
   * **Example** (Read the filesystem failure message)
   *
   * ```ts
   * import { SbomWriteError } from "@beep/sbom/Sbom"
   *
   * const error = SbomWriteError.make({ path: "output/bom.json", cause: new Error("Missing directory") })
   * error.message // => "Failed to write the SBOM to output/bom.json"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Failed to write the SBOM to ${this.path}`
  }
}

export declare namespace SbomWriteError {
  /**
   * `SbomWriteError` as it is encoded.
   *
   * @see {@link SbomWriteError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SbomWriteError"
    readonly path: string
    readonly cause: S.Json
  }
}

const byName: Order.Order<Component.Encoded> = Order.mapInput(
  Str.Order,
  (component: Component.Encoded) => component.name
)

const metadataWithRoot = (input: SbomInput.Admitted): SbomMetadata.Encoded => ({
  component: input.root,
  ...(P.isNotUndefined(input.metadata?.timestamp) ? { timestamp: input.metadata.timestamp } : {}),
  ...(P.isNotUndefined(input.metadata?.authors) ? { authors: input.metadata.authors } : {}),
  ...(P.isNotUndefined(input.metadata?.supplier) ? { supplier: input.metadata.supplier } : {})
})

// Dispatch data-first calls by the document's required `bomFormat` discriminator key.
const isDocumentFirst = (args: IArguments): boolean => P.hasProperty(args[0], "bomFormat")

const spaceOf = (options: SbomJsonOptions.Encoded | undefined): number =>
  P.isNotUndefined(options) && P.isNotUndefined(options.space) ? options.space : 2

const writeImpl = Effect.fn("Sbom.write")(function* (request: {
  readonly document: SbomDocument
  readonly path: string
  readonly options: SbomJsonOptions.Encoded | undefined
}): Effect.fn.Return<void, SbomWriteError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs
    .writeFileString(request.path, Sbom.toJson(request.document, request.options))
    .pipe(Effect.mapError((cause) => SbomWriteError.make({ path: request.path, cause })))
})

/**
 * The SBOM emitter: assemble, serialize, write.
 *
 * **Example** (Generate and serialize a CycloneDX SBOM)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { Sbom } from "@beep/sbom/Sbom"
 * import { Component } from "@beep/sbom/SbomDocument"
 *
 * const root = Component.make({ type: "application", name: "app", version: "1.0.0" })
 * const document = Sbom.generate({ root, components: [] })
 * const json = Sbom.toJson(document)
 * Str.includes('"specVersion": "1.6"')(json) // => true
 * ```
 *
 * @category models
 */
export class Sbom {
  private constructor() {}

  /**
   * Assemble a CycloneDX 1.6 document.
   *
   * **Details**
   *
   * **Total** — no error channel, because there is nothing here that can fail: the root and components are admitted
   * values (`Component.make` or a decode), so every invariant the document checks already holds. Plain records do not
   * type-check; admit them first. The document is admitted by one `SbomDocument.make`, which copies the nested values,
   * so a returned component is never the caller's object. Components are sorted by name, in code-unit order rather than
   * a locale collation, so two runs over the same inputs produce the same bytes on any host: an SBOM's digest becomes
   * an attestation subject, and a document that reordered itself between runs would change that digest for no reason. A
   * locale collation would vary with the runtime's locale and ICU data; CycloneDX requires no order.
   *
   * **Example** (Generate a document with sorted dependencies)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   *
   * import { Sbom } from "@beep/sbom/Sbom"
   * import { Component } from "@beep/sbom/SbomDocument"
   *
   * const root = Component.make({ type: "application", name: "app" })
   * const document = Sbom.generate({
   *   root,
   *   components: [
   *     Component.make({ type: "library", name: "zlib" }),
   *     Component.make({ type: "library", name: "alpha" })
   *   ]
   * })
   * pipe(
   *   document.components,
   *   A.map((component) => component.name),
   *   A.join(", ")
   * ) // => "alpha, zlib"
   * ```
   *
   * @category constructors
   */
  static readonly generate = (input: SbomInput.Admitted): SbomDocument =>
    admission.admit({
      schema: SbomDocument,
      input: {
        bomFormat: BOM_FORMAT,
        specVersion: SPEC_VERSION,
        version: 1,
        metadata: metadataWithRoot(input),
        components: A.sort(input.components, byName)
      }
    })

  /**
   * Serialize a document to canonical CycloneDX 1.6 JSON.
   *
   * **Details**
   *
   * **Total.** Absent optional fields are omitted rather than emitted as `null`, and `bomRef` becomes the
   * specification's hyphenated `bom-ref`.
   *
   * @category converting
   */
  static readonly toJson: {
    /**
     * Data-first: pass the document and optional formatting options.
     *
     * **Example** (Serialize a renamed component reference)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import { Sbom } from "@beep/sbom/Sbom"
     * import { Component } from "@beep/sbom/SbomDocument"
     *
     * const root = Component.make({ type: "library", name: "lib", bomRef: "pkg:npm/lib@1.0.0" })
     * const document = Sbom.generate({ root, components: [] })
     * const json = Sbom.toJson(document, { space: 0 })
     * Str.includes('"bom-ref":"pkg:npm/lib@1.0.0"')(json) // => true
     * ```
     */
    (document: SbomDocument, options?: SbomJsonOptions.Encoded): string
    /**
     * Data-last: fix optional formatting options for a pipe.
     *
     * **Example** (Pipe a document into compact JSON)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Str from "effect/String"
     *
     * import { Sbom } from "@beep/sbom/Sbom"
     * import { Component } from "@beep/sbom/SbomDocument"
     *
     * const root = Component.make({ type: "library", name: "lib", bomRef: "pkg:npm/lib@1.0.0" })
     * const json = pipe(Sbom.generate({ root, components: [] }), Sbom.toJson({ space: 0 }))
     * Str.includes('"bom-ref":"pkg:npm/lib@1.0.0"')(json) // => true
     * ```
     */
    (options?: SbomJsonOptions.Encoded): (document: SbomDocument) => string
  } = dual(isDocumentFirst, (document: SbomDocument, options?: SbomJsonOptions.Encoded): string =>
    Result.match(S.encodeResult(S.fromJsonString(S.Unknown, { space: spaceOf(options) }))(documentJson(document)), {
      onFailure: defect,
      onSuccess: identity
    })
  )

  /**
   * Write a document to `path` as canonical JSON.
   *
   * **Details**
   *
   * The one fallible member; it fails with {@link SbomWriteError} and requires `FileSystem` in `R`. It does not create
   * parent directories — a caller that wants one creates it, so the failure mode stays "the path you gave me is not
   * writable" rather than "something was created somewhere".
   *
   * @category programs
   */
  static readonly write: {
    /**
     * Data-first: pass the document, destination path and optional formatting options.
     *
     * **Example** (Construct a filesystem-dependent SBOM write)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { Sbom } from "@beep/sbom/Sbom"
     * import { Component } from "@beep/sbom/SbomDocument"
     *
     * const root = Component.make({ type: "application", name: "app" })
     * const document = Sbom.generate({ root, components: [] })
     * const program = Sbom.write(document, "bom.json", { space: 0 })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      document: SbomDocument,
      path: string,
      options?: SbomJsonOptions.Encoded
    ): Effect.Effect<void, SbomWriteError, FileSystem.FileSystem>
    /**
     * Data-last: fix the destination path and optional formatting options for a pipe.
     *
     * **Example** (Pipe a document into a filesystem-dependent SBOM write)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * import { Sbom } from "@beep/sbom/Sbom"
     * import { Component } from "@beep/sbom/SbomDocument"
     *
     * const root = Component.make({ type: "application", name: "app" })
     * const program = pipe(Sbom.generate({ root, components: [] }), Sbom.write("bom.json", { space: 0 }))
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      path: string,
      options?: SbomJsonOptions.Encoded
    ): (document: SbomDocument) => Effect.Effect<void, SbomWriteError, FileSystem.FileSystem>
  } = dual(isDocumentFirst, (document: SbomDocument, path: string, options?: SbomJsonOptions.Encoded) =>
    writeImpl({ document, path, options })
  )
}
