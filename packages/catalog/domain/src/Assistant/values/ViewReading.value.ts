/**
 * What a model reads a person's words as: the changes to their view of a table, and the model that gave them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { $I } from "../../internal/identity.ts"

/**
 * A model's reading of a request for a view, with the model that answered
 *
 * **Details**
 *
 * The changes a model proposes, held to `ViewCommand`, and which provider and model gave them, and whether a
 * fallback did. It is not checked against the table's catalog yet: the assistant does that before the screen sees it.
 *
 * @see {@link ViewReading.Encoded} for the fields an adapter supplies from a model's answer.
 * @category models
 */
export class ViewReading extends S.Opaque<ViewReading, { readonly brand: unique symbol }>()(
  S.Struct({
    command: ViewCommand.pipe(S.annotateKey({ description: "The changes to the view the model proposes" })),
    answeredBy: AnsweredBy.cases.Model.pipe(
      S.annotateKey({ description: "The provider and model that answered, and whether a fallback did" })
    )
  }).pipe(
    $I.annotate("ViewReading", {
      description: "A model's reading of a request for a view, with the model that answered"
    })
  )
) {}
export declare namespace ViewReading {
  /**
   * The `ViewReading` shape as it is encoded.
   *
   * @see {@link ViewReading} for the schema that decodes these fields and holds the changes to `ViewCommand`.
   * @category models
   */
  export interface Encoded {
    readonly command: ViewCommand.Encoded
    readonly answeredBy: AnsweredBy.Model.Encoded
  }
}
