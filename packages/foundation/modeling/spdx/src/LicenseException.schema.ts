/**
 * Validated SPDX license-exception identifiers backed by the vendored exception catalog.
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

import { InvalidSpdxExpressionError } from "./License.schema.ts"
import { ACTIVE_EXCEPTION_IDS, DEPRECATED_EXCEPTION_IDS, DEPRECATED_EXCEPTION_ID_LIST } from "./internal/exceptions.ts"
import { $I } from "./internal/identity.ts"

/**
 * A validated SPDX license-exception identifier: an Effect `Schema.Class` whose `id` is a member of the SPDX exception list. The class doubles as its own schema.
 *
 * **Details**
 *
 * Unlike `License`, an exception has no reference grammar — an exception
 * identifier is valid only when it is a catalog member. Construction goes
 * through {@link LicenseException.parse} (Effect) or
 * {@link LicenseException.parseResult} (the synchronous `Result` primitive);
 * the inherited `make` remains the field-level struct constructor. Validation
 * failures reuse {@link InvalidSpdxExpressionError}, the package's single error.
 * Catalog ids come from the [SPDX Exceptions List](https://spdx.org/licenses/exceptions-index.html).
 *
 * **Example** (Parse a license exception identifier)
 *
 * ```ts
 * import { LicenseException } from "@beep/spdx/LicenseException";
 * import * as Effect from "effect/Effect";
 *
 * const program = Effect.gen(function* () {
 *   const e = yield* LicenseException.parse("Classpath-exception-2.0");
 *   return e.id;
 * });
 *
 * Effect.runSync(program) // => "Classpath-exception-2.0"
 * ```
 *
 * @see {@link LicenseException.Encoded} for the `id` and `deprecated` fields
 * @category models
 */
export class LicenseException extends S.Class<LicenseException, { readonly brand: unique symbol }>(
  $I.id("LicenseException")
)(
  {
    /**
     * The SPDX exception short identifier (e.g. `"Classpath-exception-2.0"`).
     *
     * **Example** (Read the SPDX identifier)
     *
     * ```ts
     * import { LicenseException } from "@beep/spdx/LicenseException";
     *
     * LicenseException.of("Classpath-exception-2.0").id // => "Classpath-exception-2.0"
     * ```
     *
     * @category models
     */
    id: S.String.pipe(
      S.annotateKey({
        description: 'The SPDX exception short identifier (e.g. `"Classpath-exception-2.0"`).'
      })
    ),
    /**
     * Whether `id` is a deprecated SPDX exception identifier.
     *
     * **Example** (Read the deprecation flag)
     *
     * ```ts
     * import { LicenseException } from "@beep/spdx/LicenseException";
     *
     * LicenseException.of("Classpath-exception-2.0").deprecated // => false
     * ```
     *
     * @category models
     */
    deprecated: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether `id` is a deprecated SPDX exception identifier."
      })
    )
  },
  {
    description:
      "A validated SPDX license-exception identifier: an Effect `Schema.Class` whose `id` is a member of the SPDX exception list. The class doubles as its own schema."
  }
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * The full SPDX exception catalog keyed by identifier, holding resolved
   * {@link LicenseException} domain objects for every active and deprecated
   * id. Built once from the vendored datasets at module load.
   *
   * **Example** (Find an identifier in the catalog)
   *
   * ```ts
   * import { LicenseException } from "@beep/spdx/LicenseException";
   * import * as HashMap from "effect/HashMap";
   *
   * HashMap.has(LicenseException.catalog, "Classpath-exception-2.0") // => true
   * ```
   *
   * @category constants
   */
  static readonly catalog: HashMap.HashMap<string, LicenseException> = HashMap.fromIterable([
    ...A.map(ACTIVE_EXCEPTION_IDS, (id): readonly [string, LicenseException] => [
      id,
      LicenseException.make({ id, deprecated: false })
    ]),
    ...A.map(DEPRECATED_EXCEPTION_ID_LIST, (id): readonly [string, LicenseException] => [
      id,
      LicenseException.make({ id, deprecated: true })
    ])
  ])

  /**
   * Whether `id` is a recognized SPDX exception identifier — active or
   * deprecated.
   *
   * **Example** (Distinguish catalog membership)
   *
   * ```ts
   * import { LicenseException } from "@beep/spdx/LicenseException";
   *
   * LicenseException.isKnownId("Classpath-exception-2.0") // => true
   * LicenseException.isKnownId("LicenseRef-Acme") // => false
   * ```
   *
   * @category predicates
   */
  static isKnownId(id: string): boolean {
    return HashMap.has(LicenseException.catalog, id)
  }

  /**
   * Whether `id` is specifically a deprecated SPDX exception identifier.
   *
   * **Example** (Check an active identifier for deprecation)
   *
   * ```ts
   * import { LicenseException } from "@beep/spdx/LicenseException";
   *
   * LicenseException.isDeprecatedId("Classpath-exception-2.0") // => false
   * ```
   *
   * @category predicates
   */
  static isDeprecatedId(id: string): boolean {
    return HashSet.has(DEPRECATED_EXCEPTION_IDS, id)
  }

  /**
   * Validate an exception identifier synchronously, returning a `Result`. The
   * `id` is accepted only when it is a catalog member (active or deprecated);
   * anything else fails with {@link InvalidSpdxExpressionError}.
   *
   * **Details**
   *
   * {@link LicenseException.parse} is defined in terms of this function; the
   * two never diverge. Reach for the `Effect` variant inside Effect code — it
   * carries the `LicenseException.parse` tracing span — and for this one at
   * synchronous boundaries.
   *
   * - `id` — the exception identifier to validate
   *
   * Returns a `Result` succeeding with the resolved {@link LicenseException},
   * or failing with {@link InvalidSpdxExpressionError}.
   *
   * **Example** (Validate an identifier synchronously)
   *
   * ```ts
   * import { LicenseException } from "@beep/spdx/LicenseException";
   * import * as Result from "effect/Result";
   *
   * Result.isSuccess(LicenseException.parseResult("Classpath-exception-2.0")) // => true
   * Result.isFailure(LicenseException.parseResult("unknown")) // => true
   * ```
   *
   * @category converting
   */
  static parseResult(id: string): Result.Result<LicenseException, InvalidSpdxExpressionError> {
    const known = HashMap.get(LicenseException.catalog, id)
    if (O.isSome(known)) return Result.succeed(known.value)
    return Result.fail(InvalidSpdxExpressionError.make({ input: id }))
  }

  /**
   * Validate an exception identifier. Defined in terms of
   * {@link LicenseException.parseResult} — synchronous callers can use that
   * variant directly.
   *
   * **Details**
   *
   * - `id` — the exception identifier to validate
   *
   * Returns the resolved {@link LicenseException}. Fails with
   * {@link InvalidSpdxExpressionError} when `id` is not a catalog member.
   *
   * **Example** (Validate an identifier in an Effect)
   *
   * ```ts
   * import { LicenseException } from "@beep/spdx/LicenseException";
   * import * as Effect from "effect/Effect";
   *
   * Effect.runSync(LicenseException.parse("Classpath-exception-2.0")).id // => "Classpath-exception-2.0"
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("LicenseException.parse")((id: string) =>
    Effect.fromResult(LicenseException.parseResult(id))
  )

  /**
   * Construct a {@link LicenseException} directly from already-typed parts:
   * `LicenseException.of("Classpath-exception-2.0")`. This is the field-level
   * convenience constructor, a thin wrapper over the inherited `make` — it does
   * **not** consult the catalog and does **not** validate that `id` is a known
   * exception identifier. Reach for {@link LicenseException.parse} or
   * {@link LicenseException.parseResult} when the `id` is untrusted and must be
   * validated.
   *
   * **Details**
   *
   * - `id` — the SPDX exception short identifier
   * - `deprecated` — whether `id` is a deprecated identifier; defaults to
   * `false`
   *
   * Returns the constructed {@link LicenseException}
   *
   * @category constructors
   */
  static readonly of: {
    /**
     * Data-first: constructs the exception identifier with its deprecation flag.
     *
     * **Example** (Construct an exception without catalog validation)
     *
     * ```ts
     * import { LicenseException } from "@beep/spdx/LicenseException"
     *
     * LicenseException.of("unknown").id // => "unknown"
     * LicenseException.of("Nokia-Qt-exception-1.1", true).deprecated // => true
     * ```
     */
    (id: string, deprecated?: boolean): LicenseException
    /**
     * Data-last: sets the deprecation flag before receiving an exception identifier.
     *
     * **Example** (Construct a deprecated exception in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { LicenseException } from "@beep/spdx/LicenseException"
     *
     * pipe("Nokia-Qt-exception-1.1", LicenseException.of(true)).deprecated // => true
     * ```
     */
    (deprecated?: boolean): (id: string) => LicenseException
  } = dual(
    (args) => P.isString(args[0]),
    (id: string, deprecated?: boolean): LicenseException =>
      LicenseException.make({ id, deprecated: deprecated === true })
  )

  /**
   * Returns the SPDX identifier for display without adding expression operators.
   *
   * **Example** (Display the identifier)
   *
   * ```ts
   * import { LicenseException } from "@beep/spdx/LicenseException";
   *
   * LicenseException.of("Classpath-exception-2.0").toString() // => "Classpath-exception-2.0"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return this.id
  }
}
export declare namespace LicenseException {
  /**
   * `LicenseException` as it is encoded.
   *
   * @see {@link LicenseException} for the schema that checks the `id` and `deprecated` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly deprecated: boolean
  }
}
