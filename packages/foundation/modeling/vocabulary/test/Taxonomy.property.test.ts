/**
 * The public vocabulary codec uses the same semantic version as its source and generates valid values.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Relation, RelationKind, Taxonomy, Term, TermKind } from "@beep/vocabulary/Taxonomy"

for (const [name, schema] of R.toEntries({ Relation, RelationKind, Taxonomy, Term, TermKind })) {
  it(`${name} generates only valid values`, () => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 30 })
  })
}

it.effect("rejects a nonempty version that is not semantic", () =>
  new TestSchema.Asserts(Taxonomy)
    .decoding()
    .failEffect(
      { version: "current", terms: [] },
      'Invalid SemVer "current": expected MAJOR.MINOR.PATCH\n  at ["version"]'
    )
)

const termFields = { key: "Item", iri: "urn:inventory:Item", label: "Item", aliases: [], definition: "" }
const accepts = ({
  id,
  kind,
  kinds
}: {
  readonly id: string
  readonly kind: TermKind
  readonly kinds: ReadonlyArray<RelationKind>
}) =>
  O.isSome(
    S.decodeUnknownOption(Term)({
      ...termFields,
      id,
      kind,
      relations: A.map(kinds, (kind) => ({ kind, target: "inv:Item" }))
    })
  )

it("constrains outgoing predicates and counts by kind and property origin", () => {
  expect(accepts({ id: "inv:A", kind: "Class", kinds: ["Parent", "Parent"] })).toBe(true)
  expect(accepts({ id: "inv:A", kind: "Class", kinds: ["Datatype"] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "Scheme", kinds: ["InScheme"] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "Concept", kinds: [] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "Concept", kinds: ["InstanceOf", "InScheme"] })).toBe(true)
  expect(accepts({ id: "inv:A", kind: "Concept", kinds: ["InScheme", "InScheme"] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "ObjectProperty", kinds: ["Range", "Domain", "SubPropertyOf"] })).toBe(true)
  expect(accepts({ id: "inv:A", kind: "ObjectProperty", kinds: ["Range", "ValueScheme"] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "ObjectProperty", kinds: ["Range", "Domain", "Domain"] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "ObjectProperty", kinds: ["Datatype"] })).toBe(false)
  expect(accepts({ id: "inv:A", kind: "DatatypeProperty", kinds: ["Range"] })).toBe(false)
  for (const kind of TermKind.pick(["ObjectProperty", "DatatypeProperty"]).literals) {
    expect(accepts({ id: "inv:A", kind, kinds: [] })).toBe(false)
    expect(accepts({ id: "gist:A", kind, kinds: [] })).toBe(true)
    expect(accepts({ id: "gist:A", kind, kinds: ["Domain"] })).toBe(false)
  }
})
