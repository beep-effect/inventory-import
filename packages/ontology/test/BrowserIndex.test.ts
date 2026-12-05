/**
 * Coverage and relationship checks for the vocabulary snapshot published by the browser build.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Vocabulary } from "@beep/vocabulary/Model"
import { Taxonomy, Term } from "@beep/vocabulary/Taxonomy"

import { vocabulary } from "@inventory/kernel/Terms"

import { publicIndex } from "../src/BrowserIndex.rules.ts"

const parseOptions = { onExcessProperty: "error", errors: "all" } as const

describe("public vocabulary index", () => {
  it.effect(
    "publishes each canonical term and the declared gist subset exactly once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const source = yield* S.decodeEffect(Vocabulary, parseOptions)(vocabulary)
      const index = yield* publicIndex
      const expected = [
        ...A.map(R.keys(source.classes), (key) => `Class inv:${key}`),
        ...A.map(R.keys(source.objectProperties), (key) => `ObjectProperty inv:${key}`),
        ...A.map(R.keys(source.datatypeProperties), (key) => `DatatypeProperty inv:${key}`),
        ...A.map(R.keys(source.schemes), (key) => `Scheme inv:${key}`),
        ...A.flatMap(R.toEntries(source.schemes), ([key, scheme]) =>
          A.map(R.keys(scheme.concepts), (notation) => `Concept inv:${key}-${notation}`)
        ),
        ...A.map(R.keys(source.gist.classes), (key) => `Class gist:${key}`),
        ...A.map(R.toEntries(source.gist.properties), ([key, property]) => `${property.kind}Property gist:${key}`)
      ]
      const actual = A.map(index.terms, ({ kind, id }) => `${kind} ${id}`)
      expect(index.version).toEqual(source.version)
      expect(A.sort(actual, Order.String)).toEqual(A.sort(expected, Order.String))

      const expectedMemberships = A.flatMap(R.toEntries(source.schemes), ([key, scheme]) =>
        A.map(R.keys(scheme.concepts), (notation) => `inv:${key}-${notation} in inv:${key}`)
      )
      const actualMemberships = A.flatMap(index.terms, (term) =>
        A.filterMap(Term.outgoing(term), (relation) =>
          relation.kind === "InScheme" ? Result.succeed(`${term.id} in ${relation.target}`) : Result.failVoid
        )
      )
      expect(A.sort(actualMemberships, Order.String)).toEqual(A.sort(expectedMemberships, Order.String))
    })
  )

  it.effect(
    "encodes only public fields and every navigable target resolves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const index = yield* publicIndex
      const codec = S.fromJsonString(Taxonomy)
      const json = yield* S.encodeEffect(codec)(index)
      const published = yield* S.decodeEffect(S.fromJsonString(S.Unknown))(json)
      expect(published).toEqual(Struct.assign(index, { version: vocabulary.version }))
      expect(R.keys(index)).toEqual(["version", "terms"])

      const ids = A.map(index.terms, (term) => term.id)
      for (const term of index.terms) {
        expect(R.keys<keyof Term, unknown>(term)).toEqual([
          "id",
          "key",
          "iri",
          "kind",
          "label",
          "aliases",
          "definition",
          "relations"
        ])
        for (const relation of Term.outgoing(term)) {
          expect(R.keys(relation)).toEqual(["kind", "target"])
          if (relation.kind === "Datatype") {
            expect(Str.startsWith("xsd:")(relation.target)).toBe(true)
          } else {
            expect(ids).toContain(relation.target)
          }
        }
      }
    })
  )

  it.effect(
    "retains distinct Person identities, directed properties and controlled scheme membership",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const index = yield* publicIndex
      const byId = R.fromEntries(A.map(index.terms, (term) => [term.id, term]))
      expect(byId["inv:Person"]).toMatchObject({
        label: "Person",
        iri: `${vocabulary.namespace}Person`,
        relations: [
          { kind: "Parent", target: "gist:Person" },
          { kind: "Parent", target: "inv:Party" }
        ]
      })
      expect(byId["gist:Person"]).toMatchObject({
        label: "Person",
        iri: `${vocabulary.gist.namespace}Person`,
        relations: [{ kind: "Parent", target: "gist:LivingThing" }]
      })
      expect(byId["inv:Organization"]?.relations).toContainEqual({ kind: "Parent", target: "inv:Party" })
      expect(byId["inv:recordOf"]).toMatchObject({
        kind: "ObjectProperty",
        relations: [
          { kind: "Domain", target: "inv:SourceRecord" },
          { kind: "SubPropertyOf", target: "gist:isAbout" },
          { kind: "Range", target: "inv:Party" }
        ]
      })
      expect(byId["inv:membershipStatus"]).toMatchObject({
        kind: "ObjectProperty",
        relations: [
          { kind: "Domain", target: "inv:Member" },
          { kind: "SubPropertyOf", target: "gist:isCategorizedBy" },
          { kind: "ValueScheme", target: "inv:MembershipStatusScheme" }
        ]
      })
      expect(byId["inv:MemberRoleScheme-admin"]).toMatchObject({
        kind: "Concept",
        key: "admin",
        iri: `${vocabulary.namespace}MemberRoleScheme-admin`,
        label: "Admin",
        aliases: ["Administrator"],
        definition: vocabulary.schemes.MemberRoleScheme.concepts.admin.definition,
        relations: [
          { kind: "InScheme", target: "inv:MemberRoleScheme" },
          { kind: "InstanceOf", target: "inv:Role" }
        ]
      })
    })
  )
})
