/**
 * `ShapeScope` over whichever copy it is given. In a test that is the in-memory twin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { ComparisonCopy } from "./ComparisonCopy.port.ts"
import type { ShapeScopeShape } from "./ShapeScope.port.ts"
import { ShapeScope } from "./ShapeScope.port.ts"
import { ComparisonScope } from "./values/ComparisonScope.value.ts"

/**
 * `ShapeScope` over the copy's published markers.
 *
 * @category layers
 */
export const ShapeScopeMemory: Layer.Layer<ShapeScope, never, ComparisonCopy> = Layer.effect(
  ShapeScope,
  Effect.gen(function* () {
    const copies = yield* ComparisonCopy
    const of: ShapeScopeShape["of"] = ({ organizationId }) =>
      Effect.map(
        copies.published(organizationId),
        O.map(({ generation }) => ComparisonScope.make({ organizationId, generation }))
      )
    return ShapeScope.of({ of })
  })
)
