/**
 * The selected review example and its default when the address names none.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../../internal/identity.ts"
import { GalleryState } from "./GalleryState.value.ts"

/**
 * The gallery's selected example
 *
 * **Details**
 *
 * The selected {@link GalleryState} case, with `"default"` used when `state` is omitted at construction.
 *
 * @see {@link GallerySelection.Encoded} for the `state` field
 * @category models
 */
export class GallerySelection extends S.Opaque<GallerySelection, { readonly brand: unique symbol }>()(
  S.Struct({
    state: GalleryState.pipe(
      S.annotateKey({ description: "The gallery case selected by its address" }),
      S.withConstructorDefault(Effect.succeed<GalleryState>(GalleryState.Enum.default))
    )
  }).pipe($I.annotate("GallerySelection", { description: "The gallery's selected example" }))
) {}

export declare namespace GallerySelection {
  /**
   * The case selected by the address.
   *
   * @see {@link GallerySelection} for the schema that checks the `state` field
   * @category models
   */
  export interface Encoded {
    readonly state: GalleryState.Encoded
  }
}
