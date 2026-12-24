/**
 * Validated SPDX license identifiers and the package's single typed error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"
import { ACTIVE_LICENSE_IDS, DEPRECATED_LICENSE_IDS, DEPRECATED_LICENSE_ID_LIST } from "./internal/licenseIds.ts"
import { LICENSE_META, META_FLAG_FSF_LIBRE, META_FLAG_OSI_APPROVED } from "./internal/licenseMeta.ts"

/**
 * Indicates that a string is not a valid SPDX expression fragment: an unrecognized license or exception identifier, or a malformed `LicenseRef-`/`DocumentRef-` reference.
 *
 * **Details**
 *
 * This is the package's single typed error. Both malformed grammar and an
 * unknown identifier fail through it on the `E` channel — never as a defect.
 * {@link License.parse} and
 * `LicenseException.parse` raise it, and the recursive expression parser reuses
 * it for the whole grammar (see [SPDX License Expressions](https://spdx.github.io/spdx-spec/v2.3/SPDX-license-expressions/)).
 *
 * **Example** (Inspect a typed validation error)
 *
 * ```ts
 * import { InvalidSpdxExpressionError } from "@beep/spdx/License";
 *
 * const error = InvalidSpdxExpressionError.make({ input: "unknown" });
 * error.message // => "Invalid SPDX expression: \"unknown\""
 * ```
 *
 * @see {@link InvalidSpdxExpressionError.Encoded} for the `_tag` and `input` fields
 * @category errors
 */
export class InvalidSpdxExpressionError extends S.TaggedError<
  InvalidSpdxExpressionError,
  { readonly brand: unique symbol }
>($I.id("InvalidSpdxExpressionError"))(
  "InvalidSpdxExpressionError",
  {
    /**
     * The raw input string that failed to validate.
     *
     * **Example** (Inspect the rejected input)
     *
     * ```ts
     * import { InvalidSpdxExpressionError } from "@beep/spdx/License";
     *
     * InvalidSpdxExpressionError.make({ input: "unknown" }).input // => "unknown"
     * ```
     *
     * @category models
     */
    input: S.String.pipe(S.annotateKey({ description: "The raw input string that failed to validate." }))
  },
  {
    description:
      "Indicates that a string is not a valid SPDX expression fragment: an unrecognized license or exception identifier, or a malformed `LicenseRef-`/`DocumentRef-` reference."
  }
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Formats the rejected input as the validation error's diagnostic message.
   *
   * **Example** (Read the validation diagnostic)
   *
   * ```ts
   * import { InvalidSpdxExpressionError } from "@beep/spdx/License";
   *
   * InvalidSpdxExpressionError.make({ input: "unknown" }).message // => "Invalid SPDX expression: \"unknown\""
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid SPDX expression: "${this.input}"`
  }
}
export declare namespace InvalidSpdxExpressionError {
  /**
   * `InvalidSpdxExpressionError` as it is encoded.
   *
   * @see {@link InvalidSpdxExpressionError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidSpdxExpressionError"
    readonly input: string
  }
}

const LICENSE_REF_PATTERN = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?LicenseRef-[A-Za-z0-9.-]+$/
const LicenseRefId = S.String.check(
  S.isPattern(LICENSE_REF_PATTERN, {
    description:
      'An SPDX LicenseRef identifier with an optional DocumentRef scope and nonempty idstrings: the SPDX Appendix IV production license-ref = ["DocumentRef-" idstring ":"] "LicenseRef-" idstring, where idstring = 1*(ALPHA / DIGIT / "-" / "."), as one anchored, lookahead-free pattern so matching stays cheap.'
  })
).pipe(
  S.brand("LicenseRefId"),
  $I.annotate("LicenseRefId", {
    description: "A well-formed SPDX LicenseRef identifier, optionally scoped by a DocumentRef identifier."
  })
)
const isLicenseRefId = S.is(LicenseRefId)

/**
 * A validated SPDX license identifier: an Effect `Schema.Class` whose `id` is either a member of the SPDX License List or a well-formed `LicenseRef-`/`DocumentRef-` reference. The class doubles as its own schema — there is no `*Schema` suffix.
 *
 * **Details**
 *
 * This is the catalog-level model: it validates and resolves an identifier and
 * owns the static catalog and predicates. It is deliberately distinct from the
 * expression AST's simple-license leaf (`LicenseNode`): the trailing `+`
 * ("or later") marker is an expression-level operator and does not live here,
 * and a `LicenseRef` is accepted whole as an `id` rather than decomposed.
 *
 * Construction of a resolved identifier goes through {@link License.parse}
 * (Effect) or {@link License.parseResult} (the synchronous `Result` primitive);
 * the inherited `make` remains the field-level struct constructor. Catalog ids
 * come from the [SPDX License List](https://spdx.org/licenses/).
 *
 * **Example** (Parse a license identifier and inspect its deprecation flag)
 *
 * ```ts
 * import { License } from "@beep/spdx/License";
 * import * as Effect from "effect/Effect";
 *
 * const program = Effect.gen(function* () {
 *   const mit = yield* License.parse("MIT");
 *   return [mit.id, mit.deprecated];
 * });
 *
 * Effect.runSync(program) // => ["MIT", false]
 * ```
 *
 * @see {@link License.Encoded} for the `id` and `deprecated` fields
 * @category models
 */
export class License extends S.Class<License, { readonly brand: unique symbol }>($I.id("License"))(
  {
    /**
     * The SPDX short identifier (e.g. `"MIT"`) or a `LicenseRef-`/`DocumentRef-`
     * reference string.
     *
     * **Example** (Read the SPDX identifier)
     *
     * ```ts
     * import { License } from "@beep/spdx/License";
     *
     * License.of("MIT").id // => "MIT"
     * ```
     *
     * @category models
     */
    id: S.String.pipe(
      S.annotateKey({
        description: 'The SPDX short identifier (e.g. `"MIT"`) or a `LicenseRef-`/`DocumentRef-` reference string.'
      })
    ),
    /**
     * Whether `id` is a deprecated SPDX identifier. Always `false` for a
     * `LicenseRef`/`DocumentRef` reference.
     *
     * **Example** (Read the deprecation flag)
     *
     * ```ts
     * import { License } from "@beep/spdx/License";
     *
     * License.of("MIT").deprecated // => false
     * ```
     *
     * @category models
     */
    deprecated: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether `id` is a deprecated SPDX identifier. Always `false` for a `LicenseRef`/`DocumentRef` reference."
      })
    )
  },
  {
    description:
      "A validated SPDX license identifier: an Effect `Schema.Class` whose `id` is either a member of the SPDX License List or a well-formed `LicenseRef-`/`DocumentRef-` reference. The class doubles as its own schema — there is no `*Schema` suffix."
  }
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * The full SPDX license catalog keyed by identifier, holding resolved
   * {@link License} domain objects for every active and deprecated id. Built
   * once from the vendored datasets at module load; references are not
   * catalog members.
   *
   * **Example** (Find an identifier in the catalog)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   * import * as HashMap from "effect/HashMap";
   *
   * HashMap.has(License.catalog, "MIT") // => true
   * ```
   *
   * @category constants
   */
  static readonly catalog: HashMap.HashMap<string, License> = HashMap.fromIterable([
    ...A.map(ACTIVE_LICENSE_IDS, (id): readonly [string, License] => [id, License.make({ id, deprecated: false })]),
    ...A.map(DEPRECATED_LICENSE_ID_LIST, (id): readonly [string, License] => [
      id,
      License.make({ id, deprecated: true })
    ])
  ])

  /**
   * Whether `id` is a recognized SPDX license identifier — active or
   * deprecated. A grammatically valid `LicenseRef`/`DocumentRef` is not a
   * catalog member and returns `false`.
   *
   * **Example** (Distinguish catalog membership)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   *
   * License.isKnownId("MIT") // => true
   * License.isKnownId("LicenseRef-Acme") // => false
   * ```
   *
   * @category predicates
   */
  static isKnownId(id: string): boolean {
    return HashMap.has(License.catalog, id)
  }

  /**
   * Whether `id` is specifically a deprecated SPDX license identifier.
   *
   * **Example** (Check an active identifier for deprecation)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   *
   * License.isDeprecatedId("MIT") // => false
   * ```
   *
   * @category predicates
   */
  static isDeprecatedId(id: string): boolean {
    return HashSet.has(DEPRECATED_LICENSE_IDS, id)
  }

  /**
   * Whether `id` matches the `LicenseRef-`/`DocumentRef-` reference grammar.
   * A reference is valid without catalog membership; this is the grammar
   * predicate the expression parser consults.
   *
   * **Example** (Recognize a document-scoped reference)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   *
   * License.isLicenseRef("DocumentRef-Acme:LicenseRef-Custom") // => true
   * License.isLicenseRef("LicenseRef-") // => false
   * ```
   *
   * @category predicates
   */
  static isLicenseRef(id: string): boolean {
    return isLicenseRefId(id)
  }

  /**
   * Validate a license identifier synchronously, returning a `Result`. The
   * `id` is accepted when it is a catalog member (active or deprecated) or a
   * well-formed `LicenseRef`/`DocumentRef` reference; anything else fails with
   * {@link InvalidSpdxExpressionError}.
   *
   * **Details**
   *
   * {@link License.parse} is defined in terms of this function; the two never
   * diverge. Reach for the `Effect` variant inside Effect code — it carries
   * the `License.parse` tracing span — and for this one at synchronous
   * boundaries.
   *
   * - `id` — the license identifier to validate
   *
   * Returns a `Result` succeeding with the resolved {@link License}, or
   * failing with {@link InvalidSpdxExpressionError}.
   *
   * **Example** (Validate an identifier synchronously)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   * import * as Result from "effect/Result";
   *
   * Result.isSuccess(License.parseResult("MIT")) // => true
   * Result.isFailure(License.parseResult("unknown")) // => true
   * ```
   *
   * @category converting
   */
  static parseResult(id: string): Result.Result<License, InvalidSpdxExpressionError> {
    const known = HashMap.get(License.catalog, id)
    if (O.isSome(known)) return Result.succeed(known.value)
    if (isLicenseRefId(id)) return Result.succeed(License.make({ id, deprecated: false }))
    return Result.fail(InvalidSpdxExpressionError.make({ input: id }))
  }

  /**
   * Validate a license identifier. Defined in terms of
   * {@link License.parseResult} — synchronous callers can use that variant
   * directly.
   *
   * **Details**
   *
   * - `id` — the license identifier to validate
   *
   * Returns the resolved {@link License}. Fails with
   * {@link InvalidSpdxExpressionError} when `id` is neither a catalog member
   * nor a valid reference.
   *
   * **Example** (Validate an identifier in an Effect)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   * import * as Effect from "effect/Effect";
   *
   * Effect.runSync(License.parse("MIT")).id // => "MIT"
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("License.parse")((id: string) => Effect.fromResult(License.parseResult(id)))

  /**
   * Construct a {@link License} directly from already-typed parts:
   * `License.of("MIT")`. This is the field-level convenience constructor, a thin
   * wrapper over the inherited `make` — it does **not** consult the catalog and
   * does **not** validate that `id` is a known identifier or a well-formed
   * reference. Reach for {@link License.parse} or {@link License.parseResult}
   * when the `id` is untrusted and must be validated.
   *
   * **Details**
   *
   * - `id` — the SPDX short identifier or `LicenseRef`/`DocumentRef` reference
   * - `deprecated` — whether `id` is a deprecated identifier; defaults to
   * `false`
   *
   * Returns the constructed {@link License}
   *
   * @category constructors
   */
  static readonly of: {
    /**
     * Data-first: constructs the identifier with its deprecation flag.
     *
     * **Example** (Construct a license without catalog validation)
     *
     * ```ts
     * import { License } from "@beep/spdx/License"
     *
     * License.of("unknown").id // => "unknown"
     * License.of("GPL-3.0", true).deprecated // => true
     * ```
     */
    (id: string, deprecated?: boolean): License
    /**
     * Data-last: sets the deprecation flag before receiving an identifier.
     *
     * **Example** (Construct a deprecated license in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { License } from "@beep/spdx/License"
     *
     * pipe("GPL-3.0", License.of(true)).deprecated // => true
     * ```
     */
    (deprecated?: boolean): (id: string) => License
  } = dual(
    (args) => P.isString(args[0]),
    (id: string, deprecated?: boolean): License => License.make({ id, deprecated: deprecated === true })
  )

  /**
   * The canonical SPDX web page for this license — for example
   * `https://spdx.org/licenses/MIT.html` — or `Option.none()` when `id` is not
   * a catalog member.
   *
   * **Details**
   *
   * A `LicenseRef-`/`DocumentRef-` reference names a license that lives in the
   * consuming document, not on spdx.org, and so has no page; the same holds
   * for an id this catalog does not know. `None` is the honest answer there —
   * templating the URL anyway would hand callers a confidently broken link.
   *
   * **Example** (Look up a catalog license URL and handle a custom reference)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   * import * as O from "effect/Option";
   *
   * O.getOrNull(License.of("MIT").referenceUrl) // => "https://spdx.org/licenses/MIT.html"
   * O.getOrNull(License.of("LicenseRef-Acme").referenceUrl) // => null
   * ```
   *
   * @category getters
   */
  get referenceUrl(): O.Option<string> {
    return HashMap.has(LICENSE_META, this.id) ? O.some(`https://spdx.org/licenses/${this.id}.html`) : O.none()
  }

  /**
   * The license's full title from the SPDX License List — `"MIT License"` for
   * `MIT` — or `Option.none()` when `id` is not a catalog member, including
   * every `LicenseRef-`/`DocumentRef-` reference.
   *
   * **Example** (Read the title and handle a custom reference)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   * import * as O from "effect/Option";
   *
   * O.getOrNull(License.of("MIT").name) // => "MIT License"
   * O.getOrNull(License.of("LicenseRef-Acme").name) // => null
   * ```
   *
   * @category getters
   */
  get name(): O.Option<string> {
    return LICENSE_META.pipe(
      HashMap.get(this.id),
      O.map((meta) => meta[1])
    )
  }

  /**
   * Whether the OSI has approved this license. `false` for a reference and for
   * any uncataloged id — the flag is an assertion about a known license, so
   * the absence of a catalog entry is never "approved".
   *
   * **Example** (Check OSI approval and a custom reference)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   *
   * License.of("MIT").osiApproved // => true
   * License.of("LicenseRef-Acme").osiApproved // => false
   * ```
   *
   * @category getters
   */
  get osiApproved(): boolean {
    return LICENSE_META.pipe(
      HashMap.get(this.id),
      O.exists((meta) => (meta[2] & META_FLAG_OSI_APPROVED) !== 0)
    )
  }

  /**
   * Whether the FSF lists this license as libre. `false` for a reference and
   * for any uncataloged id.
   *
   * **Gotchas**
   *
   * The FSF's list is much shorter than the OSI's and the two disagree in both
   * directions: `0BSD` is OSI-approved and not FSF-libre, `Apache-1.0` is
   * FSF-libre and not OSI-approved. Never derive one flag from the other.
   *
   * **Example** (Inspect independent FSF and OSI flags)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   *
   * License.of("0BSD").osiApproved // => true
   * License.of("0BSD").fsfLibre // => false
   * License.of("Apache-1.0").fsfLibre // => true
   * License.of("Apache-1.0").osiApproved // => false
   * ```
   *
   * @category getters
   */
  get fsfLibre(): boolean {
    return LICENSE_META.pipe(
      HashMap.get(this.id),
      O.exists((meta) => (meta[2] & META_FLAG_FSF_LIBRE) !== 0)
    )
  }

  /**
   * Returns the SPDX identifier for display without adding expression operators.
   *
   * **Example** (Display the identifier)
   *
   * ```ts
   * import { License } from "@beep/spdx/License";
   *
   * License.of("MIT").toString() // => "MIT"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return this.id
  }
}
export declare namespace License {
  /**
   * `License` as it is encoded.
   *
   * @see {@link License} for the schema that checks the `id` and `deprecated` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly deprecated: boolean
  }
}
