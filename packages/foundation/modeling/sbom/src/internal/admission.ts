/**
 * The internal admission seam through which `Sbom.generate` constructs its document.
 *
 * @packageDocumentation
 */

import * as MutableRef from "effect/MutableRef"
import type * as S from "effect/Schema"

/**
 * Function shape for admitting a schema input through its `make` constructor.
 *
 * @category models
 */
export type AdmitFn = <Self extends S.Top>(request: {
  readonly schema: Self
  readonly input: Self["~type.make.in"]
}) => Self["Type"]

const defaultAdmit: AdmitFn = ({ schema, input }) => schema.make(input)

const admitRef = MutableRef.make<AdmitFn>(defaultAdmit)

/**
 * Admit a value through its schema's `make`.
 *
 * **Gotchas**
 *
 * The one door an `SbomDocument` goes through on its way out of `Sbom.generate`, and the only place admission tests can
 * count admission work: a schema's `make` memoizes itself as a non-configurable own property on first read, so it
 * cannot be wrapped once any test in a shared worker has built a document. `admission` holds the current function in a
 * `MutableRef` so a test can swap it and restore the previous handler.
 *
 * **Example** (Admit a component)
 *
 * ```ts
 * import { Component } from "../SbomDocument.ts"
 * import { admission } from "./admission.ts"
 *
 * const component = admission.admit({ schema: Component, input: { type: "library", name: "left-pad" } })
 * component.name // => "left-pad"
 * ```
 *
 * @category constructors
 */
export const admission = {
  admit: <Self extends S.Top>(request: {
    readonly schema: Self
    readonly input: Self["~type.make.in"]
  }): Self["Type"] => MutableRef.get(admitRef)(request),
  swap: (next: AdmitFn): AdmitFn => {
    const previous = MutableRef.get(admitRef)
    MutableRef.set(admitRef, next)
    return previous
  }
}
