/**
 * The documentation model's schema: a hand-written model (`fixtures/DocModel.fixture.json`, one module as
 * `@inventory/kernel/Role` is written) decodes, keeps a module record, a dual's two overloads, a schema with its twins
 * folded in, its annotation, its facets and its links, and encodes back to the same JSON; a model that breaks one
 * rule is refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { DocLinkResolution, DocModel, DocModelJson } from "../src/commands/Docs/DocModel.schema.ts"
import fixture from "./fixtures/DocModel.fixture.json" with { type: "json" }

type ApiEncoded = (typeof fixture.apis)[number]

// The fixture with one api record changed; the result is unknown, since it need not be a model.
const changeApi =
  (index: number) =>
  (change: (api: ApiEncoded) => unknown): unknown => ({
    ...fixture,
    apis: A.map(fixture.apis, (api, at) => (at === index ? change(api) : api))
  })

const changeRole = changeApi(0)
const changeHasRole = changeApi(1)

const refusals: ReadonlyArray<readonly [string, unknown]> = [
  ["a version the schema does not know", { ...fixture, version: 2 }],
  ["a time that is not a time", { ...fixture, generatedAt: "yesterday" }],
  [
    "a module hash that is not a sha256",
    { ...fixture, modules: A.map(fixture.modules, (module) => ({ ...module, hash: "abc" })) }
  ],
  ["a role outside the closed list", changeRole((api) => ({ ...api, category: { role: "rules", from: "written" } }))],
  ["a category with no source", changeRole((api) => ({ ...api, category: { role: "models" } }))],
  ["a form no declaration has", changeRole((api) => ({ ...api, form: "enum" }))],
  ["a file kind the registry does not know", changeRole((api) => ({ ...api, kind: "helpers" }))],
  [
    "an overload form that is neither data-first nor data-last",
    changeHasRole((api) => ({
      ...api,
      overloads: A.map(api.overloads, (overload) => ({ ...overload, form: "curried" }))
    }))
  ],
  [
    "a twin of a form a twin cannot have",
    changeRole((api) => ({ ...api, twins: A.map(api.twins, (twin) => ({ ...twin, form: "class" })) }))
  ],
  [
    "an example with no title",
    changeHasRole((api) => ({ ...api, examples: A.map(api.examples, (example) => ({ ...example, title: "" })) }))
  ],
  [
    "an example with no code",
    changeHasRole((api) => ({ ...api, examples: A.map(api.examples, (example) => ({ ...example, code: "" })) }))
  ],
  ["a stretch that ends before it starts", changeRole((api) => ({ ...api, source: { ...api.source, range: [9, 3] } }))],
  [
    "a lead left out instead of null",
    changeRole((api) => ({ ...api, description: { whenToUse: null, details: null, gotchas: null } }))
  ],
  ["an empty lead instead of null", changeRole((api) => ({ ...api, description: { ...api.description, lead: "" } }))],
  [
    "an unresolved link with an unknown reason",
    changeHasRole((api) => ({
      ...api,
      links: A.map(api.links, (link) => ({ ...link, resolution: { ...link.resolution, reason: "private" } }))
    }))
  ],
  [
    "an ontology pointer through an unknown helper",
    changeRole((api) => ({
      ...api,
      annotations: { ...api.annotations, about: { ...api.annotations?.about, via: "term" } }
    }))
  ]
]

describe("DocModel", () => {
  it.effect(
    "decodes a hand-written model",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const model = yield* S.decodeUnknownEffect(DocModel)(fixture)
      expect(A.map(model.modules, (module) => module.id)).toEqual(["module:@inventory/kernel/Role"])
      const [schema, dual] = model.apis
      // A schema and its twins are one record, with its annotation and its generated role.
      expect(A.map(schema?.twins ?? [], (twin) => twin.form)).toEqual(["type", "namespace"])
      expect(
        O.flatMap(O.fromUndefinedOr(schema), (api) =>
          O.flatMap(api.annotations, (annotations) => O.map(annotations.about, (about) => about.term))
        )
      ).toEqual(O.some("inv:MemberRoleScheme"))
      expect(O.flatMap(O.fromUndefinedOr(schema), (api) => O.map(api.category, (facet) => facet.role))).toEqual(
        O.some("models")
      )
      // A dual has a record for each overload, each with its form, and its links resolved or not.
      expect(A.map(dual?.overloads ?? [], (overload) => overload.form)).toEqual(["data-last", "data-first"])
      expect(O.flatMap(O.fromUndefinedOr(dual), (api) => api.form)).toEqual(O.some("dual"))
      expect(A.map(dual?.links ?? [], (link) => DocLinkResolution.guards.Resolved(link.resolution))).toEqual([
        true,
        false
      ])
    })
  )

  it.effect(
    "encodes back to the JSON it was read from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const Json = S.fromJsonString(S.Unknown)
      const text = yield* S.encodeEffect(Json)(fixture)
      const model = yield* S.decodeEffect(DocModelJson)(text)
      const again = yield* S.encodeEffect(DocModelJson)(model)
      const read = yield* S.decodeEffect(Json)(again)
      expect(read).toEqual(fixture)
    })
  )

  it.effect.each(refusals)(
    "refuses %s",
    Effect.fnUntraced(function* ([, input]): Effect.fn.Return<void, DocModel> {
      const refusal = yield* Effect.flip(S.decodeUnknownEffect(DocModel)(input))
      expect(refusal).toBeInstanceOf(S.SchemaError)
    })
  )
})
