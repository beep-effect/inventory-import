/**
 * The names a browser gives itself, for the one question whether it can keep an import without a connection.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../../internal/identity.ts"

/**
 * The names of the browser and of the engine it is built on
 *
 * **Details**
 *
 * Only browsers built on Chromium publish this list, and only over a secure connection.
 *
 * @see {@link BrowserBrands.Encoded} for the list as the browser gives it
 * @category models
 */
export class BrowserBrands extends S.Opaque<BrowserBrands, { readonly brand: unique symbol }>()(
  S.Struct({
    brands: S.Array(
      S.Struct({ brand: S.String.annotateKey({ description: "One name, of the browser or of its engine" }) })
    ).annotateKey({ description: "Every name the browser gives itself" })
  }).pipe($I.annotate("BrowserBrands", { description: "The names of the browser and of the engine it is built on" }))
) {
  static readonly #decode = S.decodeUnknownOption(BrowserBrands)
  /** Whether the names are those of a browser whose storage the offline import was measured in. */
  static readonly isChromium = (given: unknown): boolean =>
    O.exists(BrowserBrands.#decode(given), ({ brands }) => A.some(brands, ({ brand }) => brand === "Chromium"))
}
export declare namespace BrowserBrands {
  /**
   * The list as the browser gives it.
   *
   * @see {@link BrowserBrands} for the schema that reads the list
   * @category models
   */
  export interface Encoded {
    readonly brands: ReadonlyArray<{ readonly brand: string }>
  }
}
