/**
 * A cost in US dollars, read from its digits as a decimal, never through a float, with what is worked out of it.
 *
 * @packageDocumentation
 */

import * as BigDecimal from "effect/BigDecimal"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A cost as stored: digits, with up to four decimals, no sign, no exponent.
 *
 * @category constants
 */
export const decimalPattern = /^\d{1,12}(?:\.\d{1,4})?$/

const CostDigits = S.String.check(S.isPattern(decimalPattern))
  .annotate({ examples: ["12.33"] })
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )

// A cost drawn for a test is built from its whole dollars and its ten-thousandths, so every draw is a cost: a decimal
// drawn at random and then checked would almost never have four decimals or fewer, and the draw would run out.
class CostParts extends S.Opaque<CostParts, { readonly brand: unique symbol }>()(
  S.Struct({
    dollars: S.Int.check(S.isBetween({ minimum: 0, maximum: 999_999_999_999 })),
    tenThousandths: S.Int.check(S.isBetween({ minimum: 0, maximum: 9_999 }))
  }).pipe(
    $I.annotate("CostParts", {
      description: "A cost drawn for a test: its whole dollars and its ten-thousandths"
    })
  )
) {}
const isCost = (input: unknown): input is BigDecimal.BigDecimal =>
  BigDecimal.isBigDecimal(input) && pipe(input, BigDecimal.format, CostDigits.is)
const Cost = S.declare(isCost).pipe(
  $I.annotate("Cost", {
    description: "A cost in US dollars, exact",
    expected: "a cost of 0 or more with up to 4 decimals and 12 whole digits",
    toCodecArbitrary: () =>
      S.link<BigDecimal.BigDecimal>()(CostParts, {
        decode: SchemaGetter.transform((parts: CostParts) =>
          BigDecimal.normalize(BigDecimal.make(BigInt(parts.dollars) * 10_000n + BigInt(parts.tenThousandths), 4))
        ),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/**
 * A cost in US dollars, as a decimal string read from the digits
 *
 * **Details**
 *
 * A cost in US dollars: a decimal in code, exact, and its shortest digits on the wire and in the database ("12.5",
 * never "12.50"), so two costs that are equal are stored as the same text. Never negative, at most four decimals and
 * twelve whole digits. Decision (C2) of the contexts brief.
 *
 * **Example** (Encoding a padded cost in canonical decimal form)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
 *
 * const decode = S.decodeEffect(UnitCost)
 * const encode = S.encodeEffect(UnitCost)
 * const cost = await Effect.runPromise(decode("12.50"))
 * await cost.pipe(encode, Effect.runPromise) // => "12.5"
 * ```
 *
 * @see {@link UnitCost.Encoded} for the unit cost supplied as a string
 * @category models
 */
export const UnitCost = CostDigits.pipe(
  S.decodeTo(S.BigDecimalFromString),
  S.decodeTo(Cost),
  $I.annotate("UnitCost", {
    description: "A cost in US dollars, as a decimal string read from the digits"
  }),
  // Name the wire side so the document reuses this schema wherever it describes a cost.
  S.annotateEncoded(
    $I.named("UnitCost", {
      description: "A cost in US dollars, as a decimal string read from the digits"
    })
  ),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)
export type UnitCost = typeof UnitCost.Type
export declare namespace UnitCost {
  /**
   * The encoded value of `UnitCost`, written out.
   *
   * @see {@link UnitCost} for the schema that checks the unit cost supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A cost as its shortest digits: what the wire and the database hold.
 *
 * **Example** (A cost as its shortest digits: what the wire and the database hold)
 *
 * ```ts
 * import * as BigDecimal from "effect/BigDecimal"
 * import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
 *
 * costDigits(BigDecimal.fromStringUnsafe("12.50")) // => "12.5"
 * ```
 *
 * @category formatting
 */
export const costDigits = (cost: UnitCost): string => BigDecimal.format(cost)

/**
 * A cost as ten-thousandths of a dollar, exact, for adding costs up without a float.
 *
 * **Example** (A cost as ten-thousandths of a dollar, exact, for adding costs up without a float)
 *
 * ```ts
 * import * as BigDecimal from "effect/BigDecimal"
 * import { decimalUnits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
 *
 * decimalUnits(BigDecimal.fromStringUnsafe("12.5")) // => 125000n
 * ```
 *
 * @category converting
 */
export const decimalUnits = (cost: UnitCost): bigint => BigDecimal.scale(cost, 4).value

/**
 * Ten-thousandths of a dollar as dollars with at least two decimals ("48.6", exact) for a total on screen.
 *
 * **Example** (Rendering stored units as a decimal cost)
 *
 * ```ts
 * import { unitsToDecimal } from "@inventory/catalog-contract/Item/values/UnitCost.value"
 *
 * unitsToDecimal(125000n) // => "12.50"
 * ```
 *
 * @category formatting
 */
export const unitsToDecimal = (units: bigint): string => {
  const whole = units / 10000n
  const fraction = Str.padStart(4, "0")(`${units % 10000n}`)
  const trimmed = Str.replace(/0{1,2}$/, "")(fraction)
  return `${whole}.${trimmed}`
}
