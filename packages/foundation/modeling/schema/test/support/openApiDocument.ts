/**
 * Reads a published OpenAPI document in a test: what it holds at a path of keys, and a field's description, written on
 * the field itself or beside the shared schema it points at. The API document tests of every contract read theirs with
 * these.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { $I } from "../../src/internal/identity.ts"

/** A field's own description. */
class Described extends S.Opaque<Described, { readonly brand: unique symbol }>()(
  S.Struct({ description: S.NonEmptyString }).pipe(
    $I.annotate("Described", { description: "A field of the document with its own description" })
  )
) {}
declare namespace Described {
  export interface Encoded {
    readonly description: string
  }
}

/** A field that points at a shared schema, with its description beside it (`allOf: [{ $ref }, { description }]`). */
class AllOf extends S.Opaque<AllOf, { readonly brand: unique symbol }>()(
  S.Struct({ allOf: S.Array(S.Unknown) }).pipe(
    $I.annotate("AllOf", { description: "A field of the document made of the schemas it lists" })
  )
) {}
declare namespace AllOf {
  export interface Encoded {
    readonly allOf: ReadonlyArray<unknown>
  }
}

const isDescribed = S.is(S.toType(Described))

/**
 * Whether a field of the document points at the schemas it lists (`allOf`): a shared schema, with its description
 * beside it.
 *
 * **Example** (Telling a pointing field from a plain one)
 *
 * ```ts
 * import { isAllOf } from "@beep/schema/OpenApiDocument"
 *
 * isAllOf({ allOf: [{ $ref: "#/components/schemas/Sku" }] }) // => true
 * isAllOf({ type: "string" }) // => false
 * ```
 *
 * @category guards
 */
export const isAllOf: (property: unknown) => property is { readonly allOf: ReadonlyArray<unknown> } = S.is(
  S.toType(AllOf)
)

/**
 * What a document holds at a path of keys, if anything: `documentAt(document)("components", "schemas", "Counted")`.
 *
 * **Example** (Reading a schema of the document)
 *
 * ```ts
 * import { documentAt } from "@beep/schema/OpenApiDocument"
 *
 * const at = documentAt({ components: { schemas: { Counted: { type: "object" } } } })
 *
 * at("components", "schemas", "Counted") // => O.some({ type: "object" })
 * at("components", "schemas", "Missing") // => O.none()
 * ```
 *
 * @category getters
 */
export const documentAt =
  (document: unknown) =>
  (...keys: ReadonlyArray<string>): O.Option<unknown> =>
    A.reduce(keys, O.some<unknown>(document), (node, key) =>
      O.flatMap(node, (found) => (P.hasProperty(found, key) ? O.some(found[key]) : O.none()))
    )

/**
 * A field's description: its own, or the one written beside the shared schema it points at (`allOf`), or none.
 *
 * **Example** (Reading a field's description either way)
 *
 * ```ts
 * import { descriptionOf } from "@beep/schema/OpenApiDocument"
 *
 * descriptionOf({ description: "The item's code" }) // => O.some("The item's code")
 * descriptionOf({ allOf: [{ $ref: "#/components/schemas/Sku" }, { description: "The item's code" }] }) // => O.some("The item's code")
 * descriptionOf({ type: "string" }) // => O.none()
 * ```
 *
 * @category getters
 */
export const descriptionOf = (property: unknown): O.Option<string> =>
  isDescribed(property)
    ? O.some(property.description)
    : isAllOf(property)
      ? A.findFirst(property.allOf, isDescribed).pipe(O.map((one) => one.description))
      : O.none()
