/**
 * The raw document the composer returns before the public document wraps it. It carries every diagnostic the composer found, in source order.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { YamlNode } from "../YamlNode.ts"
import { RawDiagnostic } from "./diagnostics.ts"
import { $I } from "./identity.ts"

/**
 * **Example** (Represent a version directive)
 *
 * ```ts
 * import { RawDirective } from "./rawDocument.ts"
 * const directive = RawDirective.make({ name: "YAML", parameters: ["1.2"] })
 * console.log(directive.parameters[0]) // 1.2
 * ```
 *
 * @category schemas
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
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly parameters: ReadonlyArray<string>
  }
}

/**
 * A composed YAML document with raw, offset-based diagnostics.
 *
 * **Example** (Represent an empty document)
 *
 * ```ts
 * import { RawYamlDocument } from "./rawDocument.ts"
 * const document = RawYamlDocument.make({
 *   contents: null, errors: [], warnings: [], directives: [],
 *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
 * })
 * console.log(document.contents) // null
 * ```
 *
 * @category schemas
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
