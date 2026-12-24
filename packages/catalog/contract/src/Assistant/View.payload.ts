/**
 * What the table assistant is sent: the person's request in words and the table's columns, which every answer is
 * checked against.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { maxPrompt } from "./View.read.ts"
import { ColumnCatalog } from "./values/ColumnCatalog.value.ts"

// The table assistant: a request typed in words becomes a checked change to the person's own view of a table. Any
// signed-in member may use it, because it changes nothing stored; it is still a POST under the identity middleware,
// so the session, the organization and the same-origin rule apply as everywhere else.

// The limit is checked after the trim, so the document's own `maxLength` cannot state it: the sentence does.
const promptDescription = `What the person wants to see, in their words. Spaces around it are dropped; what is left is 1 to ${maxPrompt} characters`

/**
 * A request for a view of a table, with the table's columns
 *
 * **Details**
 *
 * What the screen sends: the person's request and the table's columns, which every answer is checked against.
 *
 * @see {@link ViewRequest.Encoded} for fields such as `prompt` and `table`
 * @category models
 */
export class ViewRequest extends S.Opaque<ViewRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    prompt: S.Trim.check(S.isNonEmpty(), S.isMaxLength(maxPrompt))
      .pipe(S.annotateEncoded({ description: promptDescription, examples: ["only kilograms, cheapest first"] }))
      .annotateKey({ description: promptDescription, messageMissingKey: "Type what you want to see in the table." }),
    table: S.String.check(S.isMinLength(1), S.isMaxLength(40)).annotateKey({
      description: 'Which table the request is about, as the person reads its name ("Items")',
      examples: ["Items"]
    }),
    columns: ColumnCatalog,
    searchable: S.Boolean.annotateKey({ description: "The table has a search box over every column" })
  }).pipe($I.annotate("ViewRequest", { description: "A request for a view of a table, with the table's columns" }))
) {
  static readonly Prompt = this.fields.prompt.pipe(withStatics((schema) => ({ decodeOption: S.decodeOption(schema) })))
}
export declare namespace ViewRequest {
  /**
   * `ViewRequest` on the wire.
   *
   * @see {@link ViewRequest} for the schema that checks fields such as `prompt` and `table`
   * @category models
   */
  export interface Encoded {
    readonly prompt: string
    readonly table: string
    readonly columns: ColumnCatalog.Encoded
    readonly searchable: boolean
  }
}
