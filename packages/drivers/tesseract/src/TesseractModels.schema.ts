/**
 * The data the Tesseract driver works with: its engine configuration, the scripts it routes, the language plan for one
 * source and the reading of one page. The parsers that build them from Tesseract's output live beside this module.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"
import { UnitInterval } from "@beep/schema/UnitInterval"

import { $I } from "./internal/identity.ts"

const defaultPageTimeoutMillis = PosInt.make(60_000)
const defaultTesseractPath = "tesseract"

/**
 * Executable path and per-page timeout for the Tesseract command-line engine.
 *
 * **Details**
 *
 * Both fields have defaults, applied when the value is made and when it is decoded: `tesseract` on the `PATH`, and one
 * minute for one call on one page.
 *
 * **Example** (Default engine configuration)
 *
 * ```ts
 * import { TesseractConfig } from "@beep/tesseract/TesseractModels"
 *
 * TesseractConfig.make({}).tesseractPath // => "tesseract"
 * ```
 *
 * @see {@link TesseractConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TesseractConfig extends S.Opaque<TesseractConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    pageTimeoutMillis: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(defaultPageTimeoutMillis)),
      S.annotateKey({ description: "Timeout in milliseconds for one Tesseract call on one page." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultPageTimeoutMillis))
    ),
    tesseractPath: S.NonEmptyString.pipe(
      S.withConstructorDefault(Effect.succeed(defaultTesseractPath)),
      S.annotateKey({ description: "Executable path or command name of tesseract." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultTesseractPath))
    )
  }).pipe(
    $I.annotate("TesseractConfig", {
      description: "Executable path and per-page timeout for the Tesseract command-line engine."
    })
  )
) {
  /**
   * Decodes a configuration, filling the fields a caller left out with their defaults.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace TesseractConfig {
  /**
   * {@link TesseractConfig} as it is encoded.
   *
   * @see {@link TesseractConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pageTimeoutMillis?: number
    readonly tesseractPath?: string
  }
}

/**
 * Writing systems Tesseract's orientation and script detection can name and this driver routes.
 *
 * **Example** (Check a detected script)
 *
 * ```ts
 * import { TesseractScript } from "@beep/tesseract/TesseractModels"
 *
 * TesseractScript.is("Han") // => true
 * TesseractScript.is("Klingon") // => false
 * ```
 *
 * @see {@link TesseractScript.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TesseractScript = LiteralKit([
  "Latin",
  "Han",
  "Japanese",
  "Hiragana",
  "Katakana",
  "Hangul",
  "Cyrillic",
  "Arabic",
  "Hebrew",
  "Greek",
  "Devanagari"
]).pipe(
  $I.annotate("TesseractScript", {
    description: "Writing systems Tesseract's orientation and script detection can name and this driver routes."
  })
)

export type TesseractScript = typeof TesseractScript.Type

export declare namespace TesseractScript {
  /**
   * {@link TesseractScript} as it is encoded.
   *
   * @see {@link TesseractScript} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Latin"
    | "Han"
    | "Japanese"
    | "Hiragana"
    | "Katakana"
    | "Hangul"
    | "Cyrillic"
    | "Arabic"
    | "Hebrew"
    | "Greek"
    | "Devanagari"
}

/**
 * Language choice for one source: the models its script asks for, the installed ones that will be used, and the missing
 * ones.
 *
 * **Details**
 *
 * `script` is the script detection found, none when it found nothing; `selected` keeps the installed models of
 * `requested` in request order.
 *
 * **Example** (Build a plan by hand)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { TesseractLanguagePlan } from "@beep/tesseract/TesseractModels"
 *
 * const plan = TesseractLanguagePlan.make({
 *   missing: ["chi_sim"],
 *   requested: ["chi_sim", "eng"],
 *   script: O.some("Han"),
 *   selected: ["eng"]
 * })
 * plan.selected // => ["eng"]
 * ```
 *
 * @see {@link TesseractLanguagePlan.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TesseractLanguagePlan extends S.Opaque<TesseractLanguagePlan, { readonly brand: unique symbol }>()(
  S.Struct({
    missing: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Requested models that are not installed." })),
    requested: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Models the detected script asks for, in load order." })
    ),
    script: TesseractScript.pipe(
      S.annotateKey({ description: "The detected script, when detection named one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    selected: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Requested models that are installed, in request order." })
    )
  }).pipe(
    $I.annotate("TesseractLanguagePlan", {
      description:
        "Language choice for one source: the models its script asks for, the installed ones that will be used, and the missing ones."
    })
  )
) {}

export declare namespace TesseractLanguagePlan {
  /**
   * {@link TesseractLanguagePlan} as it is encoded.
   *
   * @see {@link TesseractLanguagePlan} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly missing: ReadonlyArray<string>
    readonly requested: ReadonlyArray<string>
    readonly script?: TesseractScript.Encoded
    readonly selected: ReadonlyArray<string>
  }
}

/**
 * Text of one page with its word count and mean word confidence on a zero-to-one scale.
 *
 * **Details**
 *
 * A page with no words has no mean confidence.
 *
 * **Example** (Build a page reading by hand)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { UnitInterval } from "@beep/schema/UnitInterval"
 * import { TesseractPageReading } from "@beep/tesseract/TesseractModels"
 *
 * const reading = TesseractPageReading.make({ meanConfidence: O.some(UnitInterval.make(0.91)), text: "Synthetic page", wordCount: 2 })
 * reading.wordCount // => 2
 * ```
 *
 * @see {@link TesseractPageReading.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TesseractPageReading extends S.Opaque<TesseractPageReading, { readonly brand: unique symbol }>()(
  S.Struct({
    meanConfidence: UnitInterval.pipe(
      S.annotateKey({ description: "Mean word confidence from zero to one, when the page has words." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    text: S.String.pipe(S.annotateKey({ description: "The page text, lines and paragraphs rebuilt." })),
    wordCount: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many non-blank words Tesseract read on the page." })
    )
  }).pipe(
    $I.annotate("TesseractPageReading", {
      description: "Text of one page with its word count and mean word confidence on a zero-to-one scale."
    })
  )
) {}

export declare namespace TesseractPageReading {
  /**
   * {@link TesseractPageReading} as it is encoded.
   *
   * @see {@link TesseractPageReading} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly meanConfidence?: number
    readonly text: string
    readonly wordCount: number
  }
}
