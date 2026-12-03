/**
 * The corpus reader's schemas generate only valid values (schema-first SF-7): each schema of `Corpus.schema.ts` and
 * of `docs graph`'s report.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  Body,
  BodyLink,
  CorpusFolder,
  Document,
  DocumentGraph,
  Edge,
  FieldTarget,
  FileLine,
  Frontmatter,
  FrontmatterHolds,
  KnownPaths,
  LinkTarget,
  RootPath,
  UnreadDocument,
  WrittenLink
} from "../src/commands/Docs/Corpus.schema.ts"
import { GraphFinding, TypeCount } from "../src/commands/Docs/Graph.task.ts"

describe("the corpus reader's schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(RootPath).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FileLine).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CorpusFolder).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FrontmatterHolds).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Frontmatter).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Body).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WrittenLink).arbitrary().verifyGeneration()
    new TestSchema.Asserts(KnownPaths).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LinkTarget).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BodyLink).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Document).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FieldTarget).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Edge).arbitrary().verifyGeneration()
    new TestSchema.Asserts(UnreadDocument).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentGraph).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TypeCount).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GraphFinding).arbitrary().verifyGeneration()
  })
})
