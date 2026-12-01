/**
 * A refusal normalized to a field path and a message.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $FormId } from "../internal/identity.ts"

const $I = $FormId.create("Form")

/** A refusal put on a box by its path: the shape a definition's mapped failure is read into. */
export class NormalizedFieldProblem extends S.Opaque<NormalizedFieldProblem, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe($I.annoteKey("NormalizedFieldProblem.path", { description: "The box's path" })),
    message: S.String.pipe($I.annoteKey("NormalizedFieldProblem.message", { description: "What to change in the box" }))
  }).pipe($I.annoteSchema("NormalizedFieldProblem", { description: "A refusal put on a box by its path" }))
) {}

/** `NormalizedFieldProblem` as it is encoded. */
export declare namespace NormalizedFieldProblem {
  export interface Encoded {
    readonly path: string
    readonly message: string
  }
}
