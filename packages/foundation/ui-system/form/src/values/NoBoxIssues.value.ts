/**
 * What a form-level validator said of no box, as TanStack groups it.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { ErrorMessage } from "./ErrorMessage.value.ts"

/**
 * A form-level validator's issues, grouped by path
 *
 * **Details**
 *
 * A form-level validator's issues as TanStack groups them: a record of issues by path, those of no box under the empty
 * path. Only that path is read: the first issue there is what the validator said of the whole form, and the issues of
 * a box stay on the box.
 *
 * @see {@link NoBoxIssues.Encoded} for the nonempty list of errors under the empty key
 * @category models
 */
export class NoBoxIssues extends S.Opaque<NoBoxIssues, { readonly brand: unique symbol }>()(
  S.Struct({
    "": S.NonEmptyArray(ErrorMessage).pipe(
      S.annotateKey({ description: "The issues a form-level validator said of no box" })
    )
  }).pipe($I.annotate("NoBoxIssues", { description: "A form-level validator's issues, grouped by path" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(NoBoxIssues)
}

export declare namespace NoBoxIssues {
  /**
   * Validator issues that have no path to an individual field.
   *
   * @see {@link NoBoxIssues} for the schema that checks the nonempty list of errors under the empty key
   * @category models
   */
  export interface Encoded {
    readonly "": A.NonEmptyReadonlyArray<ErrorMessage.Encoded>
  }
}
