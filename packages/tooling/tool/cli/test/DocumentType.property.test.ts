/**
 * The schemas of the document types, their values' shapes and the findings of the types part and of `docs retype`
 * generate only valid values (schema-first SF-7).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { DecisionFrontmatter } from "../src/commands/Decisions/Decisions.schema.ts"
import {
  BriefFrontmatter,
  CaptureFrontmatter,
  DecisionsFrontmatter,
  DocumentFrontmatter,
  DocumentIdentifier,
  DocumentTypeName,
  ExplorationFrontmatter,
  GlossaryFrontmatter,
  GoalFrontmatter,
  GuideFrontmatter,
  HistoryFrontmatter,
  IndexFrontmatter,
  NoteFrontmatter,
  PlanFrontmatter,
  ReferenceFrontmatter,
  ResearchFrontmatter,
  StandardFrontmatter,
  TermFrontmatter
} from "../src/commands/Docs/DocumentType.schema.ts"
import { ReadmeFolder, ReadmeKey, TypeFinding, TypeHeld } from "../src/commands/Docs/DocumentTypes.check.ts"
import {
  DocumentDay,
  DocumentPath,
  DocumentText,
  ExplorationStage,
  ExplorationStatus,
  Generated,
  GoalStatus,
  PageStatus,
  Tags,
  TextOrList,
  WordList
} from "../src/commands/Docs/FrontmatterValue.schema.ts"
import { KnowledgeQuestion } from "../src/commands/Docs/Questions.schema.ts"
import { RetypeFinding } from "../src/commands/Docs/Retype.task.ts"

describe("the schemas of the document types", () => {
  it.effect("round trips each generated identifier", () =>
    new TestSchema.Asserts(DocumentIdentifier).verifyRoundTripEffect()
  )
  it("generate only valid values", () => {
    new TestSchema.Asserts(DocumentIdentifier).arbitrary().verifyGeneration()
    new TestSchema.Asserts(KnowledgeQuestion).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentText).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentDay).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentPath).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Tags).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WordList).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TextOrList).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GoalStatus).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ExplorationStatus).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ExplorationStage).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PageStatus).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Generated).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentTypeName).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionFrontmatter.fields.confirms).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(HistoryFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ReferenceFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ResearchFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PlanFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GoalFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StandardFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BriefFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ExplorationFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CaptureFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DecisionsFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(IndexFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GuideFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(NoteFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TermFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GlossaryFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentFrontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ReadmeFolder).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ReadmeKey).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TypeHeld).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TypeFinding).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RetypeFinding).arbitrary().verifyGeneration()
  })
})
