/**
 * SPDX license validation: the `SpdxLicense` branded schema (accepting real SPDX expressions plus the `UNLICENSED` and
 * `SEE LICENSE IN` special cases) and the `InvalidSpdxLicenseError` the concept raises.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import type { SpdxExpression } from "@beep/spdx/SpdxExpression"
import { SpdxExpression as SpdxExpressionOps, isValidExpression } from "@beep/spdx/SpdxExpression"

import { $I } from "./internal/identity.ts"
import { fieldValueStatics } from "./internal/wire.ts"

/**
 * Indicates that a string is not a valid SPDX license identifier or expression.
 *
 * **Details**
 *
 * Raised by `Package.setLicense` and the decode direction of `SpdxLicense`. The offending string is preserved on
 * `input`.
 *
 * **Example** (Inspect an invalid license error)
 *
 * ```ts
 * import { InvalidSpdxLicenseError } from "@beep/package-json/License"
 *
 * const error = InvalidSpdxLicenseError.make({ input: "not-a-license" })
 * error.input // => "not-a-license"
 * ```
 *
 * @see {@link InvalidSpdxLicenseError.Encoded} for the `_tag` and `input` fields
 * @see {@link SpdxLicense} for the schema that validates the license
 * @category errors
 */
export class InvalidSpdxLicenseError extends S.TaggedError<InvalidSpdxLicenseError, { readonly brand: unique symbol }>(
  $I.id("InvalidSpdxLicenseError")
)(
  "InvalidSpdxLicenseError",
  {
    /**
     * The raw input string that failed validation.
     *
     * **Example** (Recover the rejected input)
     *
     * ```ts
     * import { InvalidSpdxLicenseError } from "@beep/package-json/License"
     *
     * InvalidSpdxLicenseError.make({ input: "unknown" }).input // => "unknown"
     * ```
     *
     * @category getters
     */
    input: S.String.pipe(S.annotateKey({ description: "The raw input string that failed validation." }))
  },
  {
    description: "Indicates that a string is not a valid SPDX license identifier or expression."
  }
) {
  static readonly is = S.is(InvalidSpdxLicenseError)
  static readonly decodeEffect = S.decodeEffect(InvalidSpdxLicenseError)
  static readonly encodeEffect = S.encodeEffect(InvalidSpdxLicenseError)
  static readonly equivalence = S.toEquivalence(InvalidSpdxLicenseError)

  /**
   * Explains the validation failure and includes the rejected license string.
   *
   * **Example** (Read the license validation message)
   *
   * ```ts
   * import { InvalidSpdxLicenseError } from "@beep/package-json/License"
   *
   * InvalidSpdxLicenseError.make({ input: "unknown" }).message // => 'Invalid SPDX license "unknown": not a recognized identifier or expression'
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid SPDX license "${this.input}": not a recognized identifier or expression`
  }
}

export declare namespace InvalidSpdxLicenseError {
  /**
   * `InvalidSpdxLicenseError` as it is encoded.
   *
   * @see {@link InvalidSpdxLicenseError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidSpdxLicenseError"
    readonly input: string
  }
}

/**
 * Checks whether a string is a valid SPDX license identifier or expression, or one of the npm special cases
 * `UNLICENSED` / `SEE LICENSE IN <file>`.
 *
 * **Example** (Validate expressions and npm license placeholders)
 *
 * ```ts
 * import { isValidSpdx } from "@beep/package-json/License"
 *
 * isValidSpdx("MIT OR Apache-2.0") // => true
 * isValidSpdx("UNLICENSED") // => true
 * isValidSpdx("SEE LICENSE IN LICENSE.txt") // => true
 * isValidSpdx("not-a-license") // => false
 * ```
 *
 * @category predicates
 */
export const isValidSpdx = (value: string): boolean => {
  if (value === "UNLICENSED") return true
  if (Str.startsWith("SEE LICENSE IN ")(value) && value.length > "SEE LICENSE IN ".length) return true
  return isValidExpression(value)
}

/**
 * A valid SPDX license identifier, expression, UNLICENSED, or SEE LICENSE IN <file>.
 *
 * **Details**
 *
 * Validates and brands a manifest license string.
 *
 * **Gotchas**
 *
 * A branded value here is not necessarily parseable as SPDX: npm's `license` field admits `UNLICENSED` and
 * `SEE LICENSE IN <file>`, which the SPDX grammar does not. Reach for {@link licenseExpressionOf} to parse a branded
 * license to an SPDX expression or `Option.none()`.
 *
 * **Example** (Validate manifest license strings)
 *
 * ```ts
 * import { SpdxLicense } from "@beep/package-json/License"
 *
 * SpdxLicense.is("MIT") // => true
 * SpdxLicense.is("UNLICENSED") // => true
 * SpdxLicense.is("SEE LICENSE IN LICENSE.txt") // => true
 * ```
 *
 * @see {@link SpdxLicense.Encoded} for the spdx license supplied as a string
 * @category models
 */
export const SpdxLicense = S.String.pipe(
  S.check(
    S.makeFilterGroup([
      S.makeFilter(isValidSpdx, {
        title: "Manifest SPDX License",
        message: "Expected a valid SPDX license expression",
        description:
          "A valid SPDX license identifier or expression, UNLICENSED, or SEE LICENSE IN followed by a filename."
      })
    ])
  ),
  S.brand("SpdxLicense"),
  $I.annotate("SpdxLicense", {
    description: "A valid SPDX license identifier, expression, UNLICENSED, or SEE LICENSE IN <file>."
  }),
  withStatics(fieldValueStatics)
)

export type SpdxLicense = typeof SpdxLicense.Type

export declare namespace SpdxLicense {
  /**
   * `SpdxLicense` as it is encoded.
   *
   * @see {@link SpdxLicense} for the schema that checks the spdx license supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The parsed SPDX expression a manifest's `license` denotes, or `Option.none()` when it denotes no expression at all.
 *
 * **Details**
 *
 * `UNLICENSED` and `SEE LICENSE IN <file>` are legal in a manifest and are not SPDX expressions, so they yield
 * `Option.none()`. Everything else parses.
 *
 * **Example** (Distinguish SPDX expressions from npm license placeholders)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { SpdxLicense, licenseExpressionOf } from "@beep/package-json/License"
 *
 * const raw = "MIT"
 * const parsed = SpdxLicense.is(raw) ? O.isSome(licenseExpressionOf(raw)) : false
 * parsed // => true
 * ```
 *
 * @category converting
 */
export const licenseExpressionOf = (license: SpdxLicense): O.Option<SpdxExpression> =>
  Result.getSuccess(SpdxExpressionOps.parseResult(license))
