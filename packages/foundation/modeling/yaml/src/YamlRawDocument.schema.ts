/**
 * The raw document the composer returns before the public document wraps it, with its offset-based diagnostics and
 * its directives. It carries every diagnostic the composer found, in source order.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { YamlErrorCode } from "./YamlDiagnostic.schema.ts"
import { YamlNode } from "./YamlNode.ts"
import { $I } from "./internal/identity.ts"

/**
 * A plain, offset-based diagnostic emitted by the engine before facade materialization.
 *
 * **Details**
 *
 * A diagnostic as the engine reports it, by offset and length, before the public `YamlDiagnostic` adds its line and
 * character.
 *
 * Position is offset-based only; the facade computes `line`/`character`
 * when materializing the public `YamlDiagnostic`.
 *
 * **Example** (Validate an offset-based diagnostic)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { RawDiagnostic } from "@beep/yaml/YamlRawDocument"
 *
 * S.is(RawDiagnostic)({ code: "UnexpectedToken", message: "Unexpected token", offset: 0, length: 1 }) // => true
 * ```
 *
 * @see {@link RawDiagnostic.Encoded} for fields such as `code` and `message`
 * @category models
 */
export class RawDiagnostic extends S.Opaque<RawDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: YamlErrorCode.pipe(S.annotateKey({ description: "The pipeline error or warning code." })),
    message: S.String.pipe(S.annotateKey({ description: "The human-readable diagnostic message." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "The source offset at which the diagnostic starts." })),
    length: S.Finite.pipe(S.annotateKey({ description: "The length of the diagnostic's source span." }))
  }).pipe(
    $I.annotate("RawDiagnostic", {
      description: "A plain, offset-based diagnostic emitted by the engine before facade materialization."
    })
  )
) {}

export declare namespace RawDiagnostic {
  /**
   * `RawDiagnostic` as it is encoded.
   *
   * @see {@link RawDiagnostic} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: YamlErrorCode.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * A plain YAML directive represented by its raw name and parameter strings.
 *
 * **Example** (Represent a version directive)
 *
 * ```ts
 * import { RawDirective } from "@beep/yaml/YamlRawDocument"
 * const directive = RawDirective.make({ name: "YAML", parameters: ["1.2"] })
 * directive.parameters[0] // => "1.2"
 * ```
 *
 * @see {@link RawDirective.Encoded} for the `name` and `parameters` fields
 * @category models
 */
export class RawDirective extends S.Opaque<RawDirective, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The directive name without its leading percent marker." })),
    parameters: S.Array(S.String).pipe(S.annotateKey({ description: "The directive's parameters in source order." }))
  }).pipe(
    $I.annotate("RawDirective", {
      description: "A plain YAML directive represented by its raw name and parameter strings."
    })
  )
) {}

export declare namespace RawDirective {
  /**
   * `RawDirective` as it is encoded.
   *
   * @see {@link RawDirective} for the schema that checks the `name` and `parameters` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly parameters: ReadonlyArray<string>
  }
}

/**
 * A plain composed document consumed by the engine and materialized by the public facade.
 *
 * **Details**
 *
 * A composed YAML document with raw, offset-based diagnostics.
 *
 * **Example** (Represent an empty document)
 *
 * ```ts
 * import { RawYamlDocument } from "@beep/yaml/YamlRawDocument"
 * const document = RawYamlDocument.make({
 *   contents: null, errors: [], warnings: [], directives: [],
 *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
 * })
 * document.contents // => null
 * ```
 *
 * @see {@link RawYamlDocument.Encoded} for fields such as `contents` and `errors`
 * @see {@link RawDirective} for the directives preceding the document
 * @see {@link RawDiagnostic} for problems located by source offset
 * @category models
 */
export class RawYamlDocument extends S.Opaque<RawYamlDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    contents: S.NullOr(YamlNode).pipe(
      S.annotateKey({
        description: "The composed root node, or null for an empty document."
      })
    ),
    errors: S.Array(RawDiagnostic).pipe(S.annotateKey({ description: "Raw parse errors in reporting order." })),
    warnings: S.Array(RawDiagnostic).pipe(
      S.annotateKey({ description: "Raw recoverable warnings in reporting order." })
    ),
    directives: S.Array(RawDirective).pipe(S.annotateKey({ description: "The document directives in source order." })),
    /**
     * Leading document comment: own-line comments AHEAD of a `---` marker. A
     * header with no marker, or one after the marker, belongs to the content
     * instead — see `attachHeaderToFirstEntry`.
     *
     */
    commentBefore: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Own-line comments preceding the document-start marker."
      })
    ),
    /**
     * Trailing document comment: own-line comments after the content (or after `...`).
     *
     */
    comment: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Own-line comments following the content or document-end marker."
      })
    ),
    hasDocumentStart: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the source contains an explicit document-start marker."
      })
    ),
    hasDocumentEnd: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the source contains an explicit document-end marker."
      })
    ),
    /**
     * `true` when the `---` marker was followed by a tab in the source; the
     * canonical stringifier emits a `...` terminator for this shape.
     *
     */
    hasDocumentStartTab: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether a tab followed the document-start marker, requiring a terminator when stringified."
      })
    )
  }).pipe(
    $I.annotate("RawYamlDocument", {
      description: "A plain composed document consumed by the engine and materialized by the public facade."
    })
  )
) {}

export declare namespace RawYamlDocument {
  /**
   * `RawYamlDocument` as it is encoded.
   *
   * @see {@link RawYamlDocument} for the schema that checks fields such as `contents` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly contents: null | YamlNode.Encoded
    readonly errors: ReadonlyArray<RawDiagnostic.Encoded>
    readonly warnings: ReadonlyArray<RawDiagnostic.Encoded>
    readonly directives: ReadonlyArray<RawDirective.Encoded>
    readonly hasDocumentStart: boolean
    readonly hasDocumentEnd: boolean
    readonly hasDocumentStartTab: boolean
    readonly commentBefore?: string
    readonly comment?: string
  }
}
