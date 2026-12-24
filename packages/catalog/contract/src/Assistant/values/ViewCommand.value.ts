/**
 * What a model answers to a request of the table assistant: the changes, in order, and what was asked that they
 * cannot do. The one thing not to break: this Schema is what the model is shown and what its reply is decoded against.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { emptyAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Text, ViewChange } from "./ViewChange.value.ts"

/**
 * The most changes one request can make.
 *
 * @category constants
 */
export const maxChanges = 12

const cannotText = Text(300)
const cannotDescription =
  "In one plain sentence, what the person asked that these changes cannot do (a column the table does not have, grouping, charts, changing data). Empty when everything was done"

/**
 * The changes to make to the table's view, and what was asked that they cannot do
 *
 * **Details**
 *
 * What a model answers to a request: the changes, in order, and in one sentence anything asked that they cannot do.
 * This Schema is what the model is shown and what its reply is decoded against.
 *
 * @see {@link ViewCommand.Encoded} for the `changes` and `cannot` fields
 * @category models
 */
export class ViewCommand extends S.Opaque<ViewCommand, { readonly brand: unique symbol }>()(
  S.Struct({
    changes: S.Array(ViewChange).check(S.isMaxLength(maxChanges)),
    cannot: cannotText.pipe(
      S.decodeTo(cannotText.check(S.isMinLength(1)).pipe(emptyAsNone({ description: cannotDescription }))),
      S.flip,
      S.annotateKey({ description: cannotDescription }),
      S.flip,
      S.annotateKey({ description: cannotDescription })
    )
  }).pipe(
    $I.annotate("ViewCommand", {
      description: "The changes to make to the table's view, and what was asked that they cannot do"
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(this)
}
export declare namespace ViewCommand {
  /**
   * `ViewCommand` on the wire.
   *
   * @see {@link ViewCommand} for the schema that checks the `changes` and `cannot` fields
   * @category models
   */
  export interface Encoded {
    readonly changes: ReadonlyArray<ViewChange.Encoded>
    readonly cannot: string
  }
}
