/**
 * A refusal normalized to a field path and a message.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A refusal put on a box by its path
 *
 * **Details**
 *
 * A refusal put on a box by its path: the shape a definition's mapped failure is read into.
 *
 * @see {@link NormalizedFieldProblem.Encoded} for the `path` and `message` fields
 * @category models
 */
export class NormalizedFieldProblem extends S.Opaque<NormalizedFieldProblem, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The box's path" })),
    message: S.String.pipe(S.annotateKey({ description: "What to change in the box" }))
  }).pipe($I.annotate("NormalizedFieldProblem", { description: "A refusal put on a box by its path" }))
) {}

export declare namespace NormalizedFieldProblem {
  /**
   * The field path and the message that repairs it.
   *
   * @see {@link NormalizedFieldProblem} for the schema that checks the `path` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly message: string
  }
}
