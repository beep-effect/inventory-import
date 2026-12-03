/**
 * The decisions' schemas generate only valid values (schema-first SF-7): each schema the freeze and `supersedes:`
 * added or changed, and the comparison with main (`MainBase`).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  Decision,
  DecisionId,
  DecisionReference,
  DecisionReferenceFromString,
  DecisionReferences,
  DecisionsFinding,
  FreezeFinding,
  LegacyKey,
  LegacyValue,
  LinkKey,
  PartName,
  SupersedeFinding,
  Wanted
} from "../src/commands/Decisions/Decisions.schema.ts"
import { MainBase } from "../src/commands/Docs/AgainstMain.schema.ts"

describe("the decisions' schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(DecisionId).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PartName).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionReference).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionReferenceFromString).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionReferences).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LinkKey).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Decision).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Wanted).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LegacyKey).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LegacyValue).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionsFinding).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FreezeFinding).arbitrary().verifyGeneration()
    new TestSchema.Asserts(SupersedeFinding).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MainBase).arbitrary().verifyGeneration()
  })
})
