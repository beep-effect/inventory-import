/**
 * Artifact schemas for runtime-neutral file processing operations.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { FileExtension } from "@beep/schema/FileExtension"
import { FileName } from "@beep/schema/FileName"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { MimeType } from "@beep/schema/MimeType"
import { PosixPath } from "@beep/schema/PosixPath"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { Sha256Hex, Sha256PrefixedDigest } from "@beep/schema/Sha256"

import { $I } from "../internal/identity.ts"

const artifactExtensionPattern = /^[^./\\\u0000][^/\\\u0000]*$/u
const artifactNamePattern = /^[^/\\\u0000]+$/u
const artifactExtensionArbitraryPattern = /^[a-z0-9][a-z0-9-]{0,15}$/
const artifactNameArbitraryPattern = /^[a-z0-9][a-z0-9-]{0,23}\.[a-z0-9][a-z0-9-]{0,15}$/

const identifierStatics = <Schema extends S.Constraint>(schema: Schema) => ({
  decodeEffect: S.decodeEffect(schema),
  decodeUnknownEffect: S.decodeUnknownEffect(schema),
  encodeEffect: S.encodeEffect(schema),
  is: S.is(schema)
})

const ArtifactExtension = S.Union([
  FileExtension,
  S.NonEmptyString.check(
    S.makeFilter(
      (value: string) =>
        artifactExtensionPattern.test(value)
          ? undefined
          : "Expected a bare file extension without path separators, a leading dot, or NUL bytes.",
      {
        title: "Artifact Extension",
        description:
          "A bare source extension. File processing accepts known MIME extensions plus local-corpus extensions such as pst.",
        arbitraryConstraint: { patterns: [artifactExtensionArbitraryPattern] }
      }
    )
  )
]).pipe(
  $I.annotate("ArtifactExtension", {
    description:
      "Bare source extension accepted by the file-processing boundary. Reuses FileExtension when possible while allowing local-corpus extensions absent from the shared MIME table."
  })
)

const ArtifactName = S.Union([
  FileName,
  S.NonEmptyString.check(
    S.makeFilter(
      (value: string) =>
        artifactNamePattern.test(value)
          ? undefined
          : "Expected a file name without path separators or embedded NUL bytes.",
      {
        title: "Artifact Name",
        description: "A source artifact name without path separators or embedded NUL bytes.",
        arbitraryConstraint: { patterns: [artifactNameArbitraryPattern] }
      }
    )
  )
]).pipe(
  $I.annotate("ArtifactName", {
    description:
      "Portable source artifact name. Reuses FileName when the suffix is known while allowing extensionless or local-corpus file names."
  })
)

/**
 * A stable file-processing artifact identifier derived from a SHA-256 content digest.
 *
 * **Example** (Decode an artifact identifier)
 *
 * ```ts
 * import { ArtifactId } from "@beep/file-processing/Artifact/Artifact"
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * const id = await Effect.runPromise(
 *   ArtifactId.decodeUnknownEffect("artifact:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
 * )
 * Str.startsWith("artifact:")(id) // => true
 * ArtifactId.is(id) // => true
 * ```
 *
 * @see {@link ArtifactId.Encoded} for the identifier prefixed with `artifact:`
 * @category models
 */
export const ArtifactId = S.TemplateLiteral(["artifact:", Sha256Hex]).pipe(
  S.brand("FileProcessingArtifactId"),
  $I.annotate("ArtifactId", {
    description: "A stable file-processing artifact identifier derived from a SHA-256 content digest."
  }),
  withStatics(identifierStatics)
)

export type ArtifactId = typeof ArtifactId.Type

export declare namespace ArtifactId {
  /**
   * Encoded representation of {@link ArtifactId}.
   *
   * @see {@link ArtifactId} for the schema that checks the identifier prefixed with `artifact:`
   * @category models
   */
  export type Encoded = `artifact:${string}`
}

/**
 * A stable file-processing operation identifier derived from operation inputs.
 *
 * **Example** (Decode an operation identifier)
 *
 * ```ts
 * import { OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * const id = await Effect.runPromise(
 *   OperationId.decodeUnknownEffect("operation:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
 * )
 * Str.startsWith("operation:")(id) // => true
 * ```
 *
 * @see {@link OperationId.Encoded} for the identifier prefixed with `operation:`
 * @category models
 */
export const OperationId = S.TemplateLiteral(["operation:", Sha256Hex]).pipe(
  S.brand("FileProcessingOperationId"),
  $I.annotate("OperationId", {
    description: "A stable file-processing operation identifier derived from operation inputs."
  }),
  withStatics(identifierStatics)
)

export type OperationId = typeof OperationId.Type

export declare namespace OperationId {
  /**
   * Encoded representation of {@link OperationId}.
   *
   * @see {@link OperationId} for the schema that checks the identifier prefixed with `operation:`
   * @category models
   */
  export type Encoded = `operation:${string}`
}

/**
 * A SHA-256 content digest using the sha256:<hex> representation.
 *
 * **Example** (Decode a content digest)
 *
 * ```ts
 * import { ContentDigest } from "@beep/file-processing/Artifact/Artifact"
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * const digest = await Effect.runPromise(
 *   ContentDigest.decodeUnknownEffect("sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
 * )
 * Str.slice(0, 7)(digest) // => "sha256:"
 * ```
 *
 * @see {@link ContentDigest.Encoded} for the digest string with its `sha256:` prefix
 * @category models
 */
export const ContentDigest = Sha256PrefixedDigest.pipe(
  S.brand("FileProcessingContentDigest"),
  $I.annotate("ContentDigest", {
    description: "A SHA-256 content digest using the sha256:<hex> representation."
  }),
  withStatics(identifierStatics)
)

export type ContentDigest = typeof ContentDigest.Type

export declare namespace ContentDigest {
  /**
   * Encoded representation of {@link ContentDigest}.
   *
   * @see {@link ContentDigest} for the schema that checks the digest string with its `sha256:` prefix
   * @category models
   */
  export type Encoded = `sha256:${string}`
}

/**
 * Runtime-neutral locator kinds accepted by file-processing operation inputs.
 *
 * **Example** (Check the memory locator kind)
 *
 * ```ts
 * import { ArtifactLocatorKind } from "@beep/file-processing/Artifact/Artifact"
 *
 * ArtifactLocatorKind.is.Memory("Memory") // => true
 * ArtifactLocatorKind.literals.length // => 3
 * ```
 *
 * @see {@link ArtifactLocatorKind.Encoded} for the input alternatives including `"File"` and `"Synthetic"`
 * @category models
 */
export const ArtifactLocatorKind = LiteralKit(["File", "Synthetic", "Memory"]).pipe(
  $I.annotate("ArtifactLocatorKind", {
    description: "Runtime-neutral locator kinds accepted by file-processing operation inputs."
  })
)

export type ArtifactLocatorKind = typeof ArtifactLocatorKind.Type

export declare namespace ArtifactLocatorKind {
  /**
   * Encoded representation of {@link ArtifactLocatorKind}.
   *
   * @see {@link ArtifactLocatorKind} for the schema that distinguishes the cases including `"File"` and `"Synthetic"`
   * @category models
   */
  export type Encoded = "File" | "Synthetic" | "Memory"
}

/**
 * Runtime-neutral locator for a source artifact.
 *
 * **Example** (Make a synthetic locator)
 *
 * ```ts
 * import { ArtifactLocator } from "@beep/file-processing/Artifact/Artifact"
 * import { PosixPath } from "@beep/schema/PosixPath"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const value = await Effect.runPromise(S.decodeEffect(PosixPath)("fixtures/readme.md"))
 * ArtifactLocator.make({ kind: "Synthetic", value }).kind // => "Synthetic"
 * ```
 *
 * @see {@link ArtifactLocator.Encoded} for the `kind` and `value` fields
 * @category models
 */
export class ArtifactLocator extends S.Opaque<ArtifactLocator, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: ArtifactLocatorKind,
    value: PosixPath
  }).pipe(
    $I.annotate("ArtifactLocator", {
      description: "Runtime-neutral locator for a source artifact."
    })
  )
) {}

export declare namespace ArtifactLocator {
  /**
   * Encoded representation of {@link ArtifactLocator}.
   *
   * @see {@link ArtifactLocator} for the schema that checks the `kind` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: ArtifactLocatorKind.Encoded
    readonly value: string
  }
}

/**
 * Runtime-neutral source artifact metadata and optional in-memory bytes or text.
 *
 * **Example** (Make a source artifact)
 *
 * ```ts
 * import { ArtifactId, ArtifactLocator, ContentDigest, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
 * import { PosixPath } from "@beep/schema/PosixPath"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
 * const parts = await Effect.runPromise(
 *   Effect.all(
 *     {
 *       digest: ContentDigest.decodeUnknownEffect(`sha256:${hex}`),
 *       id: ArtifactId.decodeUnknownEffect(`artifact:${hex}`),
 *       relativePath: S.decodeEffect(PosixPath)("README.md")
 *     },
 *     { concurrency: 1 }
 *   )
 * )
 * const artifact = SourceArtifact.make({
 *   digest: parts.digest,
 *   extension: "md",
 *   id: parts.id,
 *   locator: ArtifactLocator.make({ kind: "Synthetic", value: parts.relativePath }),
 *   name: "README.md",
 *   relativePath: parts.relativePath,
 *   sizeBytes: S.Natural.make(11),
 *   text: "hello"
 * })
 * artifact.extension // => "md"
 * ```
 *
 * @see {@link SourceArtifact.Encoded} for fields such as `bytes` and `digest`
 * @category models
 */
export class SourceArtifact extends S.Opaque<SourceArtifact, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.optionalKey(S.Uint8Array),
    digest: ContentDigest,
    extension: S.optionalKey(ArtifactExtension),
    id: ArtifactId,
    locator: ArtifactLocator,
    mediaType: S.optionalKey(MimeType),
    name: ArtifactName,
    relativePath: PosixPath,
    sizeBytes: S.Natural,
    text: S.optionalKey(S.String)
  }).pipe(
    $I.annotate("SourceArtifact", {
      description: "Runtime-neutral source artifact metadata and optional in-memory bytes or text."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace SourceArtifact {
  /**
   * Encoded representation of {@link SourceArtifact}.
   *
   * @see {@link SourceArtifact} for the schema that checks fields such as `bytes` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly bytes?: Uint8Array
    readonly digest: ContentDigest.Encoded
    readonly extension?: string
    readonly id: ArtifactId.Encoded
    readonly locator: ArtifactLocator.Encoded
    readonly mediaType?: string
    readonly name: string
    readonly relativePath: string
    readonly sizeBytes: number
    readonly text?: string
  }
}

/**
 * Reference to an artifact materialized by an operation.
 *
 * **Example** (Make an artifact reference)
 *
 * ```ts
 * import { ArtifactId, ArtifactReference } from "@beep/file-processing/Artifact/Artifact"
 * import { PosixPath } from "@beep/schema/PosixPath"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const parts = await Effect.runPromise(
 *   Effect.all(
 *     {
 *       id: ArtifactId.decodeUnknownEffect("artifact:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"),
 *       relativePath: S.decodeEffect(PosixPath)("text/README.txt")
 *     },
 *     { concurrency: 1 }
 *   )
 * )
 * ArtifactReference.make({ id: parts.id, relativePath: parts.relativePath, sizeBytes: S.Natural.make(5) }).relativePath
 * // => "text/README.txt"
 * ```
 *
 * @see {@link ArtifactReference.Encoded} for fields such as `digest` and `id`
 * @category models
 */
export class ArtifactReference extends S.Opaque<ArtifactReference, { readonly brand: unique symbol }>()(
  S.Struct({
    digest: S.optionalKey(ContentDigest),
    id: ArtifactId,
    mediaType: S.optionalKey(MimeType),
    relativePath: PosixPath,
    sizeBytes: S.optionalKey(S.Natural)
  }).pipe(
    $I.annotate("ArtifactReference", {
      description: "Reference to an artifact materialized by an operation."
    })
  )
) {}

export declare namespace ArtifactReference {
  /**
   * Encoded representation of {@link ArtifactReference}.
   *
   * @see {@link ArtifactReference} for the schema that checks fields such as `digest` and `id`
   * @category models
   */
  export interface Encoded {
    readonly digest?: ContentDigest.Encoded
    readonly id: ArtifactId.Encoded
    readonly mediaType?: string
    readonly relativePath: string
    readonly sizeBytes?: number
  }
}
