/**
 * Design tokens in the Design Tokens Community Group format (2025.10), read from the styles `map components`
 * computed: colours, dimensions, font families and font weights, each with how often and where it was seen.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const count = S.Int.check(S.isGreaterThan(0))
const unit = S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))

/**
 * Where a token was seen
 *
 * @see {@link TokenUse.Encoded} for fields such as `uses` and `components`
 * @category models
 */
export class TokenUse extends S.Opaque<TokenUse, { readonly brand: unique symbol }>()(
  S.Struct({
    uses: count.pipe(S.annotateKey({ description: "Component entries whose computed style held this value" })),
    components: S.Array(text).pipe(S.annotateKey({ description: "The components that used it, sorted" })),
    properties: S.Array(text).pipe(S.annotateKey({ description: "The style properties it was read from, sorted" }))
  }).pipe($I.annotate("TokenUse", { description: "Where a token was seen" }))
) {}
export declare namespace TokenUse {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TokenUse} for the schema that checks input fields such as `uses` and `components`
   * @category models
   */
  export interface Encoded {
    readonly uses: number
    readonly components: ReadonlyArray<string>
    readonly properties: ReadonlyArray<string>
  }
}

/**
 * What map components adds beside a token's value
 *
 * @see {@link TokenExtensions.Encoded} for the token usage data under `"app-map"`
 * @category models
 */
export class TokenExtensions extends S.Opaque<TokenExtensions, { readonly brand: unique symbol }>()(
  S.Struct({
    "app-map": TokenUse.pipe(S.annotateKey({ description: "Where map components saw the value" }))
  }).pipe($I.annotate("TokenExtensions", { description: "What map components adds beside a token's value" }))
) {}
export declare namespace TokenExtensions {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TokenExtensions} for the schema that checks the token usage data under `"app-map"`
   * @category models
   */
  export interface Encoded {
    readonly "app-map": TokenUse.Encoded
  }
}

const extensions = TokenExtensions

/**
 * The colour spaces a computed style is read in
 *
 * @see {@link ColorSpace.Encoded} for the accepted color space values
 * @category models
 */
// literal-case: the Design Tokens Community Group format (2025.10) spells it so
export const ColorSpace = LiteralKit(["srgb", "oklch", "oklab"]).pipe(
  $I.annotate("ColorSpace", { description: "The colour spaces a computed style is read in" })
)
export type ColorSpace = typeof ColorSpace.Type
export declare namespace ColorSpace {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ColorSpace} for the schema that checks the accepted color space values
   * @category models
   */
  export type Encoded = ColorSpace
}

/**
 * A colour token
 *
 * @see {@link ColorToken.Encoded} for fields such as `$type` and `$value`
 * @category models
 */
export class ColorToken extends S.Opaque<ColorToken, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the Design Tokens Community Group format (2025.10) spells it so
    $type: S.Literal("color").pipe(S.annotateKey({ description: "The token's type" })),
    $value: S.Struct({
      colorSpace: ColorSpace.pipe(S.annotateKey({ description: "The colour space of the components" })),
      components: S.Tuple([S.Finite, S.Finite, S.Finite]).pipe(
        S.annotateKey({ description: "The three components, as the space defines them" })
      ),
      alpha: unit.pipe(S.annotateKey({ description: "Opacity, from 0 to 1" }))
    }).pipe(S.annotateKey({ description: "The colour" })),
    $extensions: extensions.pipe(S.annotateKey({ description: "Where the value was seen" }))
  }).pipe($I.annotate("ColorToken", { description: "A colour token" }))
) {}
export declare namespace ColorToken {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ColorToken} for the schema that checks input fields such as `colorSpace` and `components`
   * @category models
   */
  export interface Encoded {
    readonly $type: "color"
    readonly $value: {
      readonly colorSpace: ColorSpace.Encoded
      readonly components: readonly [number, number, number]
      readonly alpha: number
    }
    readonly $extensions: { readonly "app-map": TokenUse.Encoded }
  }
}

/**
 * A length token, in pixels
 *
 * **Details**
 *
 * The length is as the browser computed it.
 *
 * @see {@link DimensionToken.Encoded} for fields such as `$type` and `$value`
 * @category models
 */
export class DimensionToken extends S.Opaque<DimensionToken, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the Design Tokens Community Group format (2025.10) spells it so
    $type: S.Literal("dimension").pipe(S.annotateKey({ description: "The token's type" })),
    $value: S.Struct({
      value: S.Finite.pipe(S.annotateKey({ description: "The length" })),
      // literal-case: the Design Tokens Community Group format (2025.10) spells it so
      unit: S.Literal("px").pipe(S.annotateKey({ description: "Pixels, the unit a computed style is in" }))
    }).pipe(S.annotateKey({ description: "The length and its unit" })),
    $extensions: extensions.pipe(S.annotateKey({ description: "Where the value was seen" }))
  }).pipe($I.annotate("DimensionToken", { description: "A length token, in pixels" }))
) {}
export declare namespace DimensionToken {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link DimensionToken} for the schema that checks input fields such as `value` and `unit`
   * @category models
   */
  export interface Encoded {
    readonly $type: "dimension"
    readonly $value: { readonly value: number; readonly unit: "px" }
    readonly $extensions: { readonly "app-map": TokenUse.Encoded }
  }
}

/**
 * A font family token
 *
 * @see {@link FontFamilyToken.Encoded} for fields such as `$type` and `$value`
 * @category models
 */
export class FontFamilyToken extends S.Opaque<FontFamilyToken, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the Design Tokens Community Group format (2025.10) spells it so
    $type: S.Literal("fontFamily").pipe(S.annotateKey({ description: "The token's type" })),
    $value: S.NonEmptyArray(text).pipe(S.annotateKey({ description: "The families, first choice first" })),
    $extensions: extensions.pipe(S.annotateKey({ description: "Where the value was seen" }))
  }).pipe($I.annotate("FontFamilyToken", { description: "A font family token" }))
) {}
export declare namespace FontFamilyToken {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FontFamilyToken} for the schema that checks the nonempty list of font families and its usage data
   * @category models
   */
  export interface Encoded {
    readonly $type: "fontFamily"
    readonly $value: readonly [string, ...ReadonlyArray<string>]
    readonly $extensions: { readonly "app-map": TokenUse.Encoded }
  }
}

/**
 * A font weight token
 *
 * **Details**
 *
 * The weight is a number from 1 to 1000.
 *
 * @see {@link FontWeightToken.Encoded} for fields such as `$type` and `$value`
 * @category models
 */
export class FontWeightToken extends S.Opaque<FontWeightToken, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the Design Tokens Community Group format (2025.10) spells it so
    $type: S.Literal("fontWeight").pipe(S.annotateKey({ description: "The token's type" })),
    $value: S.Int.check(S.isBetween({ minimum: 1, maximum: 1000 })).pipe(S.annotateKey({ description: "The weight" })),
    $extensions: extensions.pipe(S.annotateKey({ description: "Where the value was seen" }))
  }).pipe($I.annotate("FontWeightToken", { description: "A font weight token" }))
) {}
export declare namespace FontWeightToken {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FontWeightToken} for the schema that checks the font weight and its usage data
   * @category models
   */
  export interface Encoded {
    readonly $type: "fontWeight"
    readonly $value: number
    readonly $extensions: { readonly "app-map": TokenUse.Encoded }
  }
}

/**
 * The design tokens read from one map components run, in four groups, each named by its rank of use
 *
 * @see {@link DesignTokens.Encoded} for fields such as `color` and `dimension`
 * @category models
 */
export class DesignTokens extends S.Opaque<DesignTokens, { readonly brand: unique symbol }>()(
  S.Struct({
    color: S.Record(S.String, ColorToken).pipe(S.annotateKey({ description: "Colours, most used first" })),
    dimension: S.Record(S.String, DimensionToken).pipe(
      S.annotateKey({ description: "Font sizes and corner radii, most used first" })
    ),
    fontFamily: S.Record(S.String, FontFamilyToken).pipe(
      S.annotateKey({ description: "Font family lists, most used first" })
    ),
    fontWeight: S.Record(S.String, FontWeightToken).pipe(
      S.annotateKey({ description: "Font weights, most used first" })
    )
  }).pipe(
    $I.annotate("DesignTokens", {
      description: "The design tokens read from one map components run, in four groups, each named by its rank of use"
    })
  )
) {}
export declare namespace DesignTokens {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link DesignTokens} for the schema that checks fields such as `color` and `dimension`
   * @category models
   */
  export interface Encoded {
    readonly color: { readonly [name: string]: ColorToken.Encoded }
    readonly dimension: { readonly [name: string]: DimensionToken.Encoded }
    readonly fontFamily: { readonly [name: string]: FontFamilyToken.Encoded }
    readonly fontWeight: { readonly [name: string]: FontWeightToken.Encoded }
  }
}
