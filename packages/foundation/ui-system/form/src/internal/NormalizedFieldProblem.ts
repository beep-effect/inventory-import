/**
 * A refusal normalized to a field path and a message.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $FormId } from "./identity.ts"

const $I = $FormId.create("Form")

/** A refusal put on a box by its path. */
class NormalizedFieldProblem extends S.Opaque<NormalizedFieldProblem, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe($I.annoteKey("NormalizedFieldProblem.path", { description: "The box's path" })),
    message: S.String.pipe($I.annoteKey("NormalizedFieldProblem.message", { description: "What to change in the box" }))
  }).pipe($I.annoteSchema("NormalizedFieldProblem", { description: "A refusal put on a box by its path" }))
) {}

/** The internal schema used to normalize and generate field problems. */
export const normalizedFieldProblem = { schema: NormalizedFieldProblem }
