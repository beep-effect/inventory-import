/**
 * `absentAsNone` puts its field's sentence on the wire for every schema it wraps, so the published API document
 * describes the field. A schema that transforms its input (a number read from text) lost it before the fix of
 * 2026-12-01 (decisions/2026-12-01-the-published-api-document-applies-all-fourteen-fixes.md, `Wire.schema.ts:65`).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as OpenApi from "effect/http-api/OpenApi"

import { absentAsNone } from "@beep/schema/Wire"

const plain = { description: "A note the person typed, left out when there is none" }
const transformed = { description: "How many were counted, as digits, left out before a count" }

class Counted extends S.Opaque<Counted, { readonly brand: unique symbol }>()(
  S.Struct({
    note: S.String.pipe(absentAsNone(plain)),
    count: S.FiniteFromString.pipe(absentAsNone(transformed))
  }).annotate({ identifier: "Counted", description: "A count with a note, either left out" })
) {}

const document = OpenApi.fromApi(
  HttpApi.make("wire").add(
    HttpApiGroup.make("counts").add(HttpApiEndpoint.get("count", "/count", { success: Counted }))
  )
)

/** What the document holds at a path of keys, if anything. */
const at = (...keys: ReadonlyArray<string>): O.Option<unknown> =>
  A.reduce(keys, O.some<unknown>(document), (node, key) =>
    O.flatMap(node, (found) => (P.hasProperty(found, key) ? O.some(found[key]) : O.none()))
  )

/** The descriptions a field of the document carries, on itself or beside a schema it points at (`allOf`). */
const descriptionsOf = (node: unknown): ReadonlyArray<unknown> =>
  A.flatten([
    P.hasProperty(node, "description") ? [node.description] : [],
    P.hasProperty(node, "allOf") && A.isArray(node.allOf) ? A.flatMap(node.allOf, descriptionsOf) : []
  ])

describe("absentAsNone in the published API document", () => {
  it("describes a field whose schema is plain", () => {
    expect(O.map(at("components", "schemas", "Counted", "properties", "note"), descriptionsOf)).toEqual(
      O.some([plain.description])
    )
  })

  it("describes a field whose schema transforms its input", () => {
    expect(O.map(at("components", "schemas", "Counted", "properties", "count"), descriptionsOf)).toEqual(
      O.some([transformed.description])
    )
  })

  it("keeps the description on both sides of the key", () => {
    expect(S.resolveAnnotationsKey(Counted.fields.count)).toEqual(transformed)
    expect(S.resolveAnnotationsKey(S.flip(Counted.fields.count))).toEqual(transformed)
  })

  it.effect(
    "still reads a key left out as None, and leaves None out again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const none = yield* S.decodeEffect(Counted)({})
      assertNone(none.note)
      assertNone(none.count)
      const leftOut = yield* S.encodeEffect(Counted)(none)
      expect(leftOut).toStrictEqual({})
      const some = yield* S.decodeEffect(Counted)({ note: "two boxes", count: "12" })
      assertSome(some.note, "two boxes")
      assertSome(some.count, 12)
      const written = yield* S.encodeEffect(Counted)(some)
      expect(written).toStrictEqual({ note: "two boxes", count: "12" })
    })
  )
})
