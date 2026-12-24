/**
 * Internal defect error for impossible ontology failures where an invariant or internal codec failed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { optionalDefect } from "@beep/schema/SchemaUtils/optionalDefect"

import { $I } from "./identity.ts"

/**
 * An unexpected internal failure in ontology evaluation, projection, or codec boundary handling.
 *
 * @see {@link OntologyDefect.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class OntologyDefect extends S.TaggedError<OntologyDefect, { readonly brand: unique symbol }>(
  $I.id("OntologyDefect")
)(
  "OntologyDefect",
  {
    message: S.String.pipe(
      S.annotateKey({ description: "Diagnostic message explaining which ontology invariant failed." })
    ),
    cause: optionalDefect("Underlying failure captured when converting an impossible error to a defect.")
  },
  {
    description: "An unexpected internal failure in ontology evaluation, projection, or codec boundary handling."
  }
) {}

export declare namespace OntologyDefect {
  /**
   * The encoded representation of an `OntologyDefect`.
   *
   * @see {@link OntologyDefect} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OntologyDefect"
    readonly message: string
    readonly cause?: unknown
  }
}
