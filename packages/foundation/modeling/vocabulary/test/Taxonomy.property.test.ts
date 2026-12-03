/**
 * The public vocabulary codec uses the same semantic version as its source and generates valid values.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as R from "effect/Record"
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
