/**
 * The published API document of the catalog groups is complete and true (decision 2026-12-01, the published API
 * document applies all 14 fixes): every field it names is described, the decisions example is in the shape a caller
 * sends, nothing is shown with a default it does not have, and the list caps are set.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpApi from "effect/http-api/HttpApi"
import * as OpenApi from "effect/http-api/OpenApi"

import { AssistantApi, ImportsApi, ItemsApi } from "@inventory/catalog-contract/Catalog.contract"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { $I } from "../src/internal/identity.ts"

const component = Str.replace(/[^a-zA-Z0-9._-]/gu, "_")

const document = OpenApi.fromApi(HttpApi.make("catalog").add(ImportsApi).add(ItemsApi).add(AssistantApi))

/** A field's own description. */
class Described extends S.Opaque<Described, { readonly brand: unique symbol }>()(
  S.Struct({ description: S.NonEmptyString })
) {}

/** A field that points at a shared schema, with its description beside it (`allOf: [{ $ref }, { description }]`). */
class AllOf extends S.Opaque<AllOf, { readonly brand: unique symbol }>()(S.Struct({ allOf: S.Array(S.Unknown) })) {}

const isDescribed = S.is(S.toType(Described))
const isAllOf = S.is(S.toType(AllOf))

/** What the document holds at a path of keys, if anything. */
const at = (...keys: ReadonlyArray<string>): O.Option<unknown> =>
  A.reduce(keys, O.some<unknown>(document), (node, key) =>
    O.flatMap(node, (found) => (P.hasProperty(found, key) ? O.some(found[key]) : O.none()))
  )

const descriptionOf = (property: unknown): O.Option<string> =>
  isDescribed(property)
    ? O.some(property.description)
    : isAllOf(property)
      ? A.findFirst(property.allOf, isDescribed).pipe(O.map((one) => one.description))
      : O.none()

const decisionFlags = ["out", "kept", "accepted", "reverted", "edits", "stored"]

describe("the catalog groups' API document", () => {
  it.effect.each([
    { schema: component($I.id("MappingChoice")), key: "at", starts: "The first revision of the draft" },
    { schema: component($I.id("StaleAccept")), key: "kind", starts: "What was taken back" },
    { schema: component($I.id("RowDecisionFlags")), key: "out", starts: "True: the person left the row out" },
    { schema: component($I.id("RowDecisionFlags")), key: "kept", starts: "True: the person kept this row" },
    {
      schema: component($I.id("RowDecisionFlags")),
      key: "accepted",
      starts: "Fields whose proposal the person accepted"
    },
    {
      schema: component($I.id("RowDecisionFlags")),
      key: "reverted",
      starts: "Fields whose fix or proposal the person undid"
    },
    { schema: component($I.id("RowDecisionFlags")), key: "edits", starts: "Values the person typed" },
    { schema: component($I.id("RowDecisionFlags")), key: "stored", starts: "For a row whose SKU is stored" }
  ])(
    "describes $schema's $key, a key with a decoding default or left out when empty",
    Effect.fnUntraced(function* ({ schema, key, starts }): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const description = yield* Effect.fromOption(
        O.flatMap(at("components", "schemas", schema, "properties", key), descriptionOf)
      )
      expect(description).toMatch(new RegExp(`^${starts}`))
    })
  )

  it("describes every flag of every stored decision it shows", () => {
    const decisionSchemas = A.filter(
      R.keys(document.components.schemas),
      (name) =>
        name === component($I.id("RowDecisionFlags")) ||
        Str.startsWith(name, `${component($I.id("RowDecisionFlags"))}_`)
    )
    expect(decisionSchemas.length).toBeGreaterThan(0)
    // Every flag named here has no description of its own in the document.
    const undescribed = A.flatMap(decisionSchemas, (schema) =>
      A.flatMap(decisionFlags, (key) =>
        O.match(O.flatMap(at("components", "schemas", schema, "properties", key), descriptionOf), {
          onNone: () => A.of(`${schema}.${key}`),
          onSome: () => A.empty<string>()
        })
      )
    )
    expect(undescribed).toStrictEqual([])
  })

  it.effect(
    "describes the rows a save did not write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const decidedSince = at(
        "paths",
        "/imports/{id}/decisions",
        "put",
        "responses",
        "200",
        "content",
        "application/json",
        "schema",
        "properties",
        "decidedSince"
      )
      const description = yield* Effect.fromOption(O.flatMap(decidedSince, descriptionOf))
      expect(description).toMatch(/^The rows named in `over` that were not/)
    })
  )

  it.effect.each([component($I.id("SaveRequest")), component($I.id("ConfirmRequest"))])(
    "gives %s's decisions example in the shape a caller sends, which reads and is written back the same",
    Effect.fnUntraced(function* (request): Effect.fn.Return<void, S.SchemaError> {
      const wire: SavedDecisions.Encoded = {
        "row-55": { accepted: ["unitCost"] },
        "row-142": { edits: { name: "Steel Tube 1in" } }
      }
      const decisions = component($I.id("NewSavedDecisions"))
      const field = at("components", "schemas", request, "properties", "set")
      const pointsToDecisions = (value: unknown): boolean =>
        P.hasProperty(value, "$ref") && value.$ref === `#/components/schemas/${decisions}`
      assertSome(
        O.map(field, (property) =>
          isAllOf(property) ? A.some(property.allOf, pointsToDecisions) : pointsToDecisions(property)
        ),
        true
      )
      assertSome(at("components", "schemas", decisions, "examples"), [wire])
      const decoded = yield* S.decodeEffect(SavedDecisions)(wire)
      const written = yield* S.encodeEffect(SavedDecisions)(decoded)
      expect(written).toStrictEqual(wire)
    })
  )

  it.effect.each(["suggestions", "takenBack"])(
    "shows an open import's %s as required, with no default",
    Effect.fnUntraced(function* (key): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const property = yield* Effect.fromOption(
        at("components", "schemas", component($I.id("ImportViewEncoded")), "properties", key)
      )
      // A default can sit on the field or beside its description (`allOf: [{ description, default }]`).
      const parts = isAllOf(property) ? A.prepend(property.allOf, property) : A.of(property)
      expect(A.filter(parts, (part) => P.hasProperty(part, "default"))).toStrictEqual([])
      const required = yield* Effect.fromOption(
        at("components", "schemas", component($I.id("ImportViewEncoded")), "required")
      )
      expect(required).toContain(key)
    })
  )

  it.each([
    { schema: component($I.id("OpenImports")), key: "views", most: 5 },
    { schema: component($I.id("PastImports")), key: "imports", most: 50 }
  ])("caps $schema's $key at $most", ({ schema, key, most }) => {
    assertSome(at("components", "schemas", schema, "properties", key, "maxItems"), most)
  })
})
