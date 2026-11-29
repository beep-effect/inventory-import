/**
 * Every exported schema of the metamodel generates only values it accepts (schema-first rule SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import {
  BaseIri,
  ClassKey,
  ClassRange,
  ClassTerm,
  Concept,
  ConceptScheme,
  DatatypePropertyTerm,
  Definition,
  Deprecation,
  Designation,
  Evidence,
  GistClass,
  GistDatatypeProperty,
  GistName,
  GistObjectProperty,
  GistParent,
  GistProjection,
  GistProperty,
  GistPropertyName,
  GistPropertyParent,
  IdentityCriterion,
  InheritedIdentity,
  KindTag,
  Label,
  LocalParent,
  Namespace,
  NoParent,
  Notation,
  ObjectPropertyTerm,
  ParentLink,
  PropertyKey,
  RangeTarget,
  Ratification,
  ReplacedTerm,
  SchemeKey,
  SchemeRange,
  StatedIdentity,
  TermKey,
  Vocabulary,
  WithdrawnTerm,
  XsdDatatype
} from "@beep/vocabulary/Model"

const runs = { arbitrary: { runs: 30 } }
const schemas = {
  BaseIri,
  ClassKey,
  ClassRange,
  ClassTerm,
  Concept,
  ConceptScheme,
  DatatypePropertyTerm,
  Definition,
  Deprecation,
  Designation,
  Evidence,
  GistClass,
  GistDatatypeProperty,
  GistName,
  GistObjectProperty,
  GistParent,
  GistProjection,
  GistProperty,
  GistPropertyName,
  GistPropertyParent,
  IdentityCriterion,
  InheritedIdentity,
  KindTag,
  Label,
  LocalParent,
  Namespace,
  NoParent,
  Notation,
  ObjectPropertyTerm,
  ParentLink,
  PropertyKey,
  RangeTarget,
  Ratification,
  ReplacedTerm,
  SchemeKey,
  SchemeRange,
  StatedIdentity,
  TermKey,
  Vocabulary,
  WithdrawnTerm,
  XsdDatatype
}

describe("every metamodel schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      runs
    )
  }
})
