/**
 * A new table-assistant entry, before it takes the saved conversation's version 2 form.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { $I } from "../../internal/identity.ts"
import type { Applied } from "./Applied.value.ts"
import { Entry } from "./Entry.value.ts"

const { id, prompt, answeredBy, note, applied } = Entry.fields

/**
 * One newly answered table-assistant request
 *
 * **Details**
 *
 * The fields known when a request finishes. A failed request always gives the person a reason.
 *
 * @see {@link NewEntry.Encoded} for the cases tagged `Applied` and `Refused` among others
 * @category models
 */
export const NewEntry = S.TaggedUnion({
  Applied: { id, prompt, answeredBy, note, applied },
  Refused: { id, prompt, answeredBy, note, reason: S.String },
  Failed: { id, prompt, reason: S.NonEmptyString }
}).pipe(
  $I.annotate("NewEntry", { description: "One newly answered table-assistant request" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type NewEntry = typeof NewEntry.Type
export declare namespace NewEntry {
  /**
   * An assistant answer with its outcome, applied changes or failure reason as stored before adding the history entry.
   *
   * @see {@link NewEntry} for the schema that checks the cases tagged `Applied` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Applied"
        readonly id: string
        readonly prompt: string
        readonly answeredBy: AnsweredBy.Encoded | null
        readonly note: string | null
        readonly applied: ReadonlyArray<Applied.Encoded>
      }
    | {
        readonly _tag: "Refused"
        readonly id: string
        readonly prompt: string
        readonly answeredBy: AnsweredBy.Encoded | null
        readonly note: string | null
        readonly reason: string
      }
    | { readonly _tag: "Failed"; readonly id: string; readonly prompt: string; readonly reason: string }
}

/**
 * The version 2 record written for a newly answered request.
 *
 * @category converting
 */
export const savedEntry: (entry: NewEntry) => Entry = NewEntry.match({
  Applied: ({ id, prompt, answeredBy, note, applied }) =>
    Entry.make({ id, prompt, answeredBy, note, applied, outcome: "Applied", reason: O.none() }),
  Refused: ({ id, prompt, answeredBy, note, reason }) =>
    Entry.make({ id, prompt, answeredBy, note, outcome: "Refused", reason: O.some(reason) }),
  Failed: ({ id, prompt, reason }) =>
    Entry.make({ id, prompt, outcome: "Failed", reason: O.some(reason), answeredBy: O.none(), note: O.none() })
})
