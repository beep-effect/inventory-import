/**
 * Measurements as typed in the dimensions popover.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"

import { $I } from "../../internal/identity.ts"

/**
 * The form fields recovered from a dimensions cell, including a cell cut short
 *
 * @see {@link DimensionsDraft.Encoded} for fields such as `length` and `width`
 * @category models
 */
export class DimensionsDraft extends S.Opaque<DimensionsDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    length: S.String.pipe(
      S.annotateKey({ description: "Length as typed or recovered from the file" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    width: S.String.pipe(
      S.annotateKey({ description: "Width as typed or recovered from the file" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    height: S.String.pipe(
      S.annotateKey({ description: "Height as typed or recovered from the file" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    unit: Dimensions.fields.unit.pipe(
      S.annotateKey({ description: "The dimensions unit, cm or in; old cells naming none were read as cm" }),
      S.withConstructorDefault(Effect.succeed("cm" as const))
    )
  }).pipe(
    $I.annotate("DimensionsDraft", {
      description: "The form fields recovered from a dimensions cell, including a cell cut short"
    })
  )
) {}
export declare namespace DimensionsDraft {
  /**
   * The encoded form accepted by the `DimensionsDraft` schema.
   *
   * @see {@link DimensionsDraft} for the schema that checks fields such as `length` and `width`
   * @category models
   */
  export interface Encoded {
    readonly length: string
    readonly width: string
    readonly height: string
    readonly unit: "cm" | "in"
  }
}
