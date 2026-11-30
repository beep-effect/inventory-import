/**
 * Every named schema of the ontology package generates only values it accepts (schema-first rule SF-7): the graph's
 * nodes, what a Turtle text states, the gates' findings, the enrolment list, the reasoner's pin, runs and results,
 * and every refusal.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { ConstructFinding, ConstructRule, Difference, FileKind, Reparse } from "../src/Constructs.rules.ts"
import { GeneratedFile } from "../src/Generated.data.ts"
import { Iri, IriNode, LiteralNode, ObjectNode, TextNode, Triple } from "../src/Graph.schema.ts"
import { LiftRefused } from "../src/Lift.rules.ts"
import {
  CollectionEntry,
  Enrolment,
  EnrolmentEntry,
  NoTermEntry,
  Placement,
  PointerFinding,
  PointerRule,
  RecordEntry,
  SchemeEntry
} from "../src/Pointers.rules.ts"
import {
  GateFailed,
  JarFound,
  JarNotFetched,
  JarNotPinned,
  JavaFound,
  JavaNotPinned,
  RobotLock,
  RobotResult,
  Run,
  RunRefused,
  Verdict
} from "../src/Reason.service.ts"
import { BlankNode, ParsedNode, ParsedTriple, TurtleRefused } from "../src/Turtle.rules.ts"
import { BooleanLexical, DateTimeLexical, WriteRefused } from "../src/Write.rules.ts"
import { NotAsked } from "./support/ask.ts"

const runs = { arbitrary: { runs: 30 } }
const schemas = {
  GeneratedFile,
  BooleanLexical,
  Iri,
  IriNode,
  LiteralNode,
  TextNode,
  ObjectNode,
  Triple,
  BlankNode,
  ParsedNode,
  ParsedTriple,
  FileKind,
  Difference,
  Reparse,
  ConstructRule,
  ConstructFinding,
  RecordEntry,
  SchemeEntry,
  CollectionEntry,
  NoTermEntry,
  EnrolmentEntry,
  Enrolment,
  PointerRule,
  PointerFinding,
  Placement,
  RobotLock,
  JavaFound,
  GateFailed,
  JarFound,
  RobotResult,
  Verdict,
  Run,
  TurtleRefused,
  LiftRefused,
  WriteRefused,
  JavaNotPinned,
  JarNotFetched,
  JarNotPinned,
  RunRefused
}

describe("every schema of the ontology package generates only valid values", () => {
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

it("NotAsked generates only valid refusals", () => {
  new TestSchema.Asserts(NotAsked).arbitrary().verifyGeneration({ runs: 30 })
})

it("date-time spelling generates only valid calendar dates", () => {
  new TestSchema.Asserts(DateTimeLexical).arbitrary().verifyGeneration({ runs: 30 })
})
