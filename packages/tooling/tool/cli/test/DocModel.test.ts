/**
 * The documentation model's schema: a hand-written model (`DocModel.fixture.json` of the fixtures, one module as
 * `@inventory/kernel/Role` is written) decodes, keeps a module record, a dual's two overloads, a schema with its twins
 * folded in, its annotation, its facets and its links, and encodes back to the same JSON; a model that breaks one
 * rule is refused, a rule of one field or one that joins records (a dual's overloads, a value's twins, a schema's
 * annotation, an id and the records it names); a file's kind is typed from the registry's closed list.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { DocLinkResolution, DocModel, DocModelJson, DocModuleKind } from "@beep/doc-model/DocModel.schema"
import { UnknownValue } from "@beep/schema/Wire"

import { kinds } from "../src/commands/Laws/Kinds.schema.ts"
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

const [role, hasRole] = fixture.apis
const roleId = "RootDeclaration:Value:@inventory/kernel/Role.Role"

// The fixture's links of hasRole with the first one's resolution replaced.
const withResolution = (resolution: unknown) =>
  changeHasRole((api) => ({
    ...api,
    links: A.map(api.links, (link, at) => (at === 0 ? { ...link, resolution } : link))
  }))

const refusals: ReadonlyArray<readonly [string, unknown]> = [
  ["a version the schema does not know", { ...fixture, version: 2 }],
  ["a time that is not a time", { ...fixture, generatedAt: "yesterday" }],
  ["a model that does not say which signatures it prints", Struct.omit(fixture, ["signatures"])],
  ["a choice of signatures the schema does not know", { ...fixture, signatures: "Values" }],
  [
    "a module hash that is not a sha256",
    { ...fixture, modules: A.map(fixture.modules, (module) => ({ ...module, hash: "abc" })) }
  ],
  ["a role outside the closed list", changeRole((api) => ({ ...api, category: { role: "rules", from: "Written" } }))],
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
    changeRole((api) => ({ ...api, twins: A.map(api.twins, (twin) => ({ ...twin, form: "Class" })) }))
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
  ["a dual's overloads on a schema", changeRole((api) => ({ ...api, overloads: hasRole?.overloads ?? [] }))],
  ["a dual with no overloads", changeHasRole((api) => ({ ...api, overloads: [] }))],
  [
    "a dual whose overloads are all data-first",
    changeHasRole((api) => ({
      ...api,
      overloads: A.map(api.overloads, (overload) => ({ ...overload, form: "DataFirst" }))
    }))
  ],
  [
    "a dual whose overloads are not numbered in order",
    changeHasRole((api) => ({
      ...api,
      overloads: A.map(api.overloads, (overload) => ({ ...overload, index: 1 - overload.index }))
    }))
  ],
  ["a schema's annotation on a dual", changeHasRole((api) => ({ ...api, annotations: role?.annotations ?? null }))],
  ["another value's twins on a dual", changeHasRole((api) => ({ ...api, twins: role?.twins ?? [] }))],
  [
    "twins on a type",
    changeRole((api) => ({ ...api, bucket: "Type", id: "RootDeclaration:Type:@inventory/kernel/Role.Role" }))
  ],
  ["an id that is not <scope>:<bucket>:<apiFqn>", changeRole((api) => ({ ...api, id: "x" }))],
  ["the same record twice", { ...fixture, apis: [...fixture.apis, role] }],
  ["a record whose module has no record", changeHasRole((api) => ({ ...api, moduleName: "@inventory/kernel/Rank" }))],
  [
    "a module id that is not module:<moduleName>",
    { ...fixture, modules: A.map(fixture.modules, (module) => ({ ...module, id: "module:Role" })) }
  ],
  ["a collision flag no other record explains", changeRole((api) => ({ ...api, hasFqnCollision: true }))],
  [
    "a resolved link to a record the model does not hold",
    withResolution(
      DocLinkResolution.cases.Resolved.make({
        apiId: "RootDeclaration:Value:@inventory/kernel/Role.Rank",
        apiFqn: "@inventory/kernel/Role.Rank"
      })
    )
  ],
  [
    "a resolved link whose name is not its record's",
    withResolution(DocLinkResolution.cases.Resolved.make({ apiId: roleId, apiFqn: "@inventory/kernel/Role.Rank" }))
  ],
  [
    "an unresolved link whose candidate the model does not hold",
    withResolution(DocLinkResolution.cases.Unresolved.make({ reason: "Ambiguous", candidates: ["value:Rank"] }))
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
      const model = yield* DocModel.decodeUnknownEffect(fixture)
      expect(A.map(model.modules, (module) => module.id)).toEqual(["module:@inventory/kernel/Role"])
      const [schema, dual] = model.apis
      // A schema and its twins are one record, with its annotation and its generated role.
      expect(A.map(schema?.twins ?? [], (twin) => twin.form)).toEqual(["Type", "Namespace"])
      expect(
        O.flatMap(O.fromUndefinedOr(schema), (api) =>
          O.flatMap(api.annotations, (annotations) => O.map(annotations.about, (about) => about.term))
        )
      ).toEqual(O.some("inv:MemberRoleScheme"))
      expect(O.flatMap(O.fromUndefinedOr(schema), (api) => O.map(api.category, (facet) => facet.role))).toEqual(
        O.some("models")
      )
      // A dual has a record for each overload, each with its form, and its links resolved or not.
      expect(A.map(dual?.overloads ?? [], (overload) => overload.form)).toEqual(["DataLast", "DataFirst"])
      expect(O.flatMap(O.fromUndefinedOr(dual), (api) => api.form)).toEqual(O.some("Dual"))
      expect(A.map(dual?.links ?? [], (link) => DocLinkResolution.guards.Resolved(link.resolution))).toEqual([
        true,
        false
      ])
    })
  )

  it.effect(
    "encodes back to the JSON it was read from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* UnknownValue.FromJson.encodeEffect(fixture)
      const model = yield* DocModelJson.decodeEffect(text)
      const again = yield* DocModelJson.encodeEffect(model)
      const read = yield* UnknownValue.FromJson.decodeEffect(again)
      expect(read).toEqual(fixture)
    })
  )

  it("types a file's kind from the registry's closed list", () => {
    // @ts-expect-error: an ending the registry does not know is no kind, to the type-check as to decoding
    const unknown: DocModuleKind = "helpers"
    assertNone(DocModuleKind.decodeOption(unknown))
    expect(DocModuleKind.literals).toEqual([...Struct.keys(kinds), "module"])
  })

  it.effect.each(refusals)(
    "refuses %s",
    Effect.fnUntraced(function* ([, input]): Effect.fn.Return<void, DocModel> {
      const refusal = yield* Effect.flip(DocModel.decodeUnknownEffect(input))
      expect(refusal).toBeInstanceOf(S.SchemaError)
    })
  )
})
