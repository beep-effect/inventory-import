/**
 * Checks the generated ontology, concept scheme and fixture graph against their committed representations.
 *
 * **Details**
 *
 * The byte comparison catches writer changes. Parsing the output with N3.js checks that serialization preserves
 * the projector’s triples. An independent gate checks the allowed predicates, types and namespaces and rejects
 * blank nodes. Hand-written invalid Turtle fixtures exercise the rejection paths.
 *
 * The committed vocabulary covers category parents, gist properties and boolean ranges. An in-memory copy adds
 * constructs absent from it, including retired terms, so these tests can exercise projection without changing the
 * published vocabulary.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestConsole from "effect/testing/TestConsole"
import * as TestSchema from "effect/testing/TestSchema"

import { ClassTerm, IdentityCriterion, Vocabulary } from "@beep/vocabulary/Model"
import { RdfVocab } from "@beep/vocabulary/Rdf"

import { Invariant } from "@inventory/kernel/Invariant"
import { vocabulary as kernelVocabulary } from "@inventory/kernel/Terms"

import unescaped from "../fixtures/negative/gate2-unescaped.ttl?raw"
import hasKey from "../fixtures/negative/gate3-hasKey.ttl?raw"
import host from "../fixtures/negative/gate3-host.ttl?raw"
import inverseFunctional from "../fixtures/negative/gate3-inverseFunctional.ttl?raw"
import sameAs from "../fixtures/negative/gate3-sameAs.ttl?raw"
import subclass from "../fixtures/negative/gate3-subclass.ttl?raw"
import restriction from "../fixtures/negative/gate3-type.ttl?raw"
import committedGraph from "../generated/fixtures/CQ-P06.graph.ttl?raw"
import committedOwl from "../generated/inventory.owl.ttl?raw"
import committedShapes from "../generated/inventory.shacl.ttl?raw"
import committedSkos from "../generated/inventory.skos.ttl?raw"
import { catalogShapes } from "../src/CatalogShapes.rules.ts"
import type { FileKind } from "../src/Constructs.rules.ts"
import {
  ConstructFinding,
  ConstructInput,
  Difference,
  constructFindings,
  differenceSentence,
  firstDifference,
  reparse
} from "../src/Constructs.rules.ts"
import { GeneratedFile, generatedFiles } from "../src/Generated.data.ts"
import { Iri, IriNode, ObjectNode, TextNode, Triple, byCodePoint, link, literal, text } from "../src/Graph.schema.ts"
import type { LiftRefused } from "../src/Lift.rules.ts"
import {
  ProjectContext,
  Projection,
  graphProjection,
  owlProjection,
  skosProjection,
  term
} from "../src/Project.rules.ts"
import { threadContext } from "../src/Thread.rules.ts"
import type { TurtleRefused } from "../src/Turtle.rules.ts"
import { BlankNode, ParsedTriple, parseTurtle, readTurtle } from "../src/Turtle.rules.ts"
import type { WriteRefused } from "../src/Write.rules.ts"
import { writeTurtle } from "../src/Write.rules.ts"
import { write } from "../src/commands/Write.command.ts"
import { $I } from "../src/internal/identity.ts"
import { constructsVocabulary } from "./support/constructs.ts"

const owlPath = "generated/inventory.owl.ttl"
const skosPath = "generated/inventory.skos.ttl"
const graphPath = "generated/fixtures/CQ-P06.graph.ttl"

const committed: R.ReadonlyRecord<string, { readonly kind: FileKind; readonly text: string }> = {
  [owlPath]: { kind: "Owl", text: committedOwl },
  [skosPath]: { kind: "Skos", text: committedSkos },
  [graphPath]: { kind: "Graph", text: committedGraph }
}

const committedAt = (path: string) => {
  const file = R.get(committed, path)
  assertTrue(O.isSome(file), `no committed Turtle file at ${path}`)
  return file.value
}

const source = "packages/kernel/src/Terms.vocab.ts"

/** A finding as its rule and what it refuses, so a changed sentence does not fail the gate's test. */
const named = (findings: ReadonlyArray<ConstructFinding>) => A.map(findings, (found) => [found.rule, found.about])

/** Gate 3 on one Turtle text, read as the `kind` file of `vocabulary`. */
const refusedIn: {
  (
    text: string,
    vocabulary: Vocabulary
  ): (kind: FileKind) => Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused>
  (
    kind: FileKind,
    text: string,
    vocabulary: Vocabulary
  ): Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused>
} = dual(
  3,
  Effect.fn("refusedIn")(function* (
    kind: FileKind,
    text: string,
    vocabulary: Vocabulary
  ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused> {
    const statements = yield* parseTurtle(vocabulary.base, text)
    return named(constructFindings(ConstructInput.make({ kind, vocabulary, statements })))
  })
)

/** Gate 3 on a hand-written text, given as the OWL file. */
const refusedAsOwl = Effect.fn("refusedAsOwl")(function* (
  text: string
): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, S.SchemaError | TurtleRefused> {
  const { vocabulary } = yield* threadContext
  return yield* refusedIn("Owl", text, vocabulary)
})

interface WritesShape {
  readonly writes: Ref.Ref<ReadonlyArray<readonly [string, string]>>
}
class Writes extends Context.Service<Writes, WritesShape>()($I.id("Writes")) {}

const recordingWrites = Layer.effectContext(
  Effect.gen(function* () {
    const writes: WritesShape["writes"] = yield* Ref.make<ReadonlyArray<readonly [string, string]>>([])
    const fs = FileSystem.makeNoop({
      makeDirectory: () => Effect.void,
      writeFileString: (path, text) => Ref.update(writes, A.append([path, text] as const))
    })
    return Context.make(Writes, Writes.of({ writes })).pipe(Context.add(FileSystem.FileSystem, fs))
  })
)

layer(Layer.mergeAll(recordingWrites, Path.layer))("the write command", (it) => {
  it.effect(
    "writes all four committed texts at the package destinations and reports their triple counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Cause.NoSuchElementError
      | PlatformError.PlatformError
      | PlatformError.BadArgument
      | S.SchemaError
      | LiftRefused
      | TurtleRefused
      | WriteRefused,
      Writes | Path.Path | FileSystem.FileSystem
    > {
      const path = yield* Path.Path
      const root = yield* path.fromFileUrl(new URL("../", import.meta.url))
      const { writes } = yield* Writes
      const start = (yield* TestConsole.logLines).length
      yield* write()
      const entries = R.toEntries(committed)
      const recorded = yield* Ref.get(writes)
      expect(recorded).toStrictEqual([
        ...A.map(entries, ([destination, file]) => [path.join(root, destination), file.text]),
        [path.join(root, "generated/inventory.shacl.ttl"), committedShapes]
      ])
      const { vocabulary } = yield* threadContext
      const reported = yield* Effect.forEach(
        entries,
        ([destination, file]) =>
          Effect.map(
            readTurtle(vocabulary.base, file.text),
            (triples) => `wrote packages/ontology/${destination}: ${triples.length} triples`
          ),
        { concurrency: 1 }
      )
      const projected = yield* catalogShapes
      const logs = yield* TestConsole.logLines
      expect(A.drop(logs, start)).toStrictEqual([
        ...reported,
        `wrote packages/ontology/generated/inventory.shacl.ttl: ${projected.triples.length} triples`
      ])
    })
  )
})

describe("gate 1, byte-compare", () => {
  it.effect(
    "the three committed files are what the projector writes now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | LiftRefused | TurtleRefused | WriteRefused> {
      const files = yield* generatedFiles()
      expect(A.map(files, ({ path, kind }) => [path, kind])).toStrictEqual([
        [owlPath, "Owl"],
        [skosPath, "Skos"],
        [graphPath, "Graph"]
      ])
      for (const file of files) {
        const difference = firstDifference(file.text, committedAt(file.path).text)
        expect(O.map(difference, (found) => differenceSentence(file.path, found))).toStrictEqual(O.none())
      }
    })
  )

  it.effect(
    "each file is LF, ends in one newline, opens with two comment lines and holds no tab or trailing space",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | LiftRefused | TurtleRefused | WriteRefused> {
      const files = yield* generatedFiles()
      for (const file of files) {
        const lines = Str.split("\n")(file.text)
        expect(Str.includes("\r")(file.text) || Str.includes("\t")(file.text)).toBe(false)
        expect(Str.endsWith("\n")(file.text) && !Str.endsWith("\n\n")(file.text)).toBe(true)
        expect(A.filter(lines, Str.startsWith("#"))).toHaveLength(2)
        expect(A.map(A.take(lines, 3), Str.startsWith("#"))).toStrictEqual([true, true, false])
        expect(A.filter(lines, (line) => Str.endsWith(" ")(line))).toStrictEqual([])
        expect(Str.includes("@base")(file.text)).toBe(false)
      }
    })
  )

  it.effect(
    "planted: a label changed in the committed text is reported with its line and the command",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | LiftRefused | TurtleRefused | WriteRefused> {
      const [owl] = yield* generatedFiles()
      const planted = Str.replace('"Member"@en', '"Members"@en')(committedOwl)
      expect(planted).not.toBe(committedOwl)
      const difference = firstDifference(owl.text, planted)
      const line = A.findFirstIndex(Str.split("\n")(committedOwl), Str.includes('"Member"@en'))
      expect(O.map(difference, (found) => found.line)).toStrictEqual(O.map(line, Num.increment))
      const sentence = O.map(difference, (found) => differenceSentence(owl.path, found))
      expect(O.exists(sentence, Str.includes("bun run beep ontology write"))).toBe(true)
      expect(O.exists(sentence, Str.includes('"Members"@en'))).toBe(true)
    })
  )

  it.effect(
    "a class that stores no id, a criterion's basis and a designation change no byte (decision 19)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | WriteRefused> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const { classes, datatypeProperties } = kernelVocabulary
      const variant = yield* Vocabulary.decodeEffect(
        {
          ...kernelVocabulary,
          classes: {
            ...classes,
            Grant: { ...classes.Grant, storesId: false },
            Member: { ...classes.Member, identity: { ...classes.Member.identity, restsOn: ["membershipIn"] } }
          },
          datatypeProperties: { ...datatypeProperties, action: { ...datatypeProperties.action, designation: "Name" } }
        },
        { onExcessProperty: "error", errors: "all" }
      )
      const varied = ProjectContext.make(Struct.assign(context, { vocabulary: variant }))
      const owl = yield* writeTurtle(owlProjection(context, source))
      const skos = yield* writeTurtle(skosProjection(context, source))
      const variedOwl = yield* writeTurtle(owlProjection(varied, source))
      const variedSkos = yield* writeTurtle(skosProjection(varied, source))
      expect([variedOwl, variedSkos]).toStrictEqual([owl, skos])
      expect(variant.classes).not.toStrictEqual(context.vocabulary.classes)
    })
  )

  it.effect("Difference decodes a difference on the first line", () => {
    const first = Difference.make({ projected: "a", committed: "b", line: 1 })
    return new TestSchema.Asserts(Difference).decoding().succeedEffect(first)
  })

  it.effect(
    "Difference refuses zero and negative line numbers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Difference> {
      const difference = { projected: "a", committed: "b" }
      const decode = Difference.decodeEffect
      const zero = yield* decode({ ...difference, line: 0 }).pipe(Effect.flip)
      const negative = yield* decode({ ...difference, line: -1 }).pipe(Effect.flip)
      expect(zero).toBeInstanceOf(S.SchemaError)
      expect(negative).toBeInstanceOf(S.SchemaError)
    })
  )

  it("reports which side has an extra line and the text on both sides", () => {
    expect(firstDifference("a\nb", "a\nb\nc")).toStrictEqual(
      Difference.makeOption({ line: 3, projected: "", committed: "c" })
    )
    expect(firstDifference("a\nb\nc", "a\nb")).toStrictEqual(
      Difference.makeOption({ line: 3, projected: "c", committed: "" })
    )
  })

  it("detects a missing final newline", () => {
    expect(O.map(firstDifference("a\nb\n", "a\nb"), (found) => found.line)).toStrictEqual(O.some(3))
    expect(firstDifference("a\nb\n", "a\nb\n")).toStrictEqual(O.none())
  })

  it.effect(
    "refuses an OWL file with the SKOS destination",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GeneratedFile> {
      const failure = yield* GeneratedFile.decodeUnknownEffect({
        kind: "Owl",
        path: skosPath,
        triples: [],
        text: ""
      }).pipe(Effect.flip)
      expect(failure).toBeInstanceOf(S.SchemaError)
    })
  )
})

describe("gate 2, re-parse", () => {
  it.effect(
    "each committed text holds exactly the triples the writer was given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | LiftRefused | TurtleRefused | WriteRefused> {
      const { vocabulary } = yield* threadContext
      const files = yield* generatedFiles()
      for (const file of files) {
        const readBack = yield* readTurtle(vocabulary.base, committedAt(file.path).text)
        const result = reparse(file.triples, readBack)
        expect([file.path, result.missing, result.extra]).toStrictEqual([file.path, [], []])
        expect(readBack).toHaveLength(file.triples.length)
      }
    })
  )

  it.effect(
    "a definition holding a quote, a backslash, a newline and a tab survives the round trip",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused | WriteRefused> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const definition = 'A "human" being, \\ written on\ntwo lines\twith a tab\rand a return.'
      const person = yield* O.match(R.get(context.vocabulary.classes, "Person"), {
        onNone: () => Effect.die(Invariant.make({ message: "the vocabulary has no Person" })),
        onSome: Effect.succeed
      })
      const variant = Vocabulary.make(
        Struct.assign(context.vocabulary, {
          classes: { ...context.vocabulary.classes, Person: ClassTerm.make(Struct.assign(person, { definition })) }
        })
      )
      const projection = owlProjection(ProjectContext.make(Struct.assign(context, { vocabulary: variant })), source)
      const text = yield* writeTurtle(projection)
      const readBack = yield* readTurtle(variant.base, text)
      const result = reparse(Projection.triplesOf(projection), readBack)
      expect([result.missing, result.extra]).toStrictEqual([[], []])
      expect(A.some(A.map(readBack, Triple.lineOf), Str.includes('\\"human\\"'))).toBe(true)
      // Each is written escaped: a raw tab or return would also read back, so the text itself is asserted.
      const written = A.findFirst(Str.split("\n")(text), Str.includes('\\"human\\"'))
      expect(
        O.map(written, (line) => A.map(['\\"', "\\\\", "\\n", "\\t", "\\r"], (escape) => Str.includes(escape)(line)))
      ).toStrictEqual(O.some([true, true, true, true, true]))
      expect(Str.includes("\t")(text) || Str.includes("\r")(text)).toBe(false)
      // The newline is escaped, so the definition is still one line of the file.
      expect(A.filter(Str.split("\n")(text), Str.includes('\\"human\\"'))).toHaveLength(1)
    })
  )

  it.effect(
    "planted: an unescaped quote is a parse error that names its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | readonly Triple[]> {
      const { vocabulary } = yield* threadContext
      const refusal = yield* Effect.flip(readTurtle(vocabulary.base, unescaped))
      expect(refusal.reason).toContain("does not parse")
      expect(refusal.reason).toContain("line 3")
    })
  )

  it.effect(
    "reports a triple written beyond the given graph as extra",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | WriteRefused | TurtleRefused> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const { vocabulary } = context
      const projection = owlProjection(context, source)
      const extra = link(`${vocabulary.namespace}Synthetic`, term("rdf", "type"), term("owl", "Class"))
      const written = yield* writeTurtle(
        Projection.make(Struct.assign(projection, { sections: [...projection.sections, [extra]] }))
      )
      const readBack = yield* readTurtle(vocabulary.base, written)
      const result = reparse(Projection.triplesOf(projection), readBack)
      expect([result.missing, result.extra]).toStrictEqual([[], [Triple.lineOf(extra)]])
    })
  )

  it.effect(
    "refuses a parsed overlong IRI and a blank object at their respective boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused> {
      const base = "https://example.org"
      const overlong = `<${base}/${Str.repeat(600)("x")}> <p> <o> .`
      const malformed = yield* Effect.flip(parseTurtle(base, overlong)).pipe(Effect.orDie)
      expect(malformed.reason).toContain("the text states something no graph here holds:")
      const blank = "<s> <p> [] ."
      const parsed = yield* parseTurtle(base, blank)
      expect(A.map(parsed, ({ subject, object }) => [subject.kind, object.kind])).toEqual([["Iri", "Blank"]])
      const refused = yield* Effect.flip(readTurtle(base, blank)).pipe(Effect.orDie)
      expect(refused.reason).toBe("the text holds a blank node, which a graph here never has")
    })
  )

  it.effect(
    "a text written from the triples less one is reported as missing that one, with no parse error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused | WriteRefused> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const projection = owlProjection(context, source)
      const given = Projection.triplesOf(projection)
      const dropped = link(
        `${context.vocabulary.namespace}Tenant`,
        `${RdfVocab.rdfs.iri}subClassOf`,
        `${context.vocabulary.namespace}Organization`
      )
      const less = Struct.assign(projection, {
        sections: A.map(
          projection.sections,
          A.filter((triple) => Triple.lineOf(triple) !== Triple.lineOf(dropped))
        )
      })
      expect(Projection.triplesOf(less)).toHaveLength(given.length - 1)
      const text = yield* writeTurtle(less)
      const readBack = yield* readTurtle(context.vocabulary.base, text)
      const result = reparse(given, readBack)
      expect([result.missing, result.extra]).toStrictEqual([[Triple.lineOf(dropped)], []])
    })
  )
})

describe("gate 3, forbidden constructs and the namespace guard", () => {
  it.effect(
    "each committed file states only what it may",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | LiftRefused | TurtleRefused | WriteRefused> {
      const { vocabulary } = yield* threadContext
      const files = yield* generatedFiles()
      for (const file of files) {
        const statements = yield* parseTurtle(vocabulary.base, committedAt(file.path).text)
        expect([
          file.path,
          named(constructFindings(ConstructInput.make({ kind: committedAt(file.path).kind, vocabulary, statements })))
        ]).toStrictEqual([file.path, []])
      }
    })
  )

  it.effect(
    "planted, and ban 5: sameness between two terms is refused by the predicate list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const found = yield* refusedAsOwl(sameAs)
      expect(found).toStrictEqual([["Predicate", `${RdfVocab.owl.iri}${"sameAs"}`]])
    })
  )

  it.effect(
    "a restriction as a type is refused by the type list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const found = yield* refusedAsOwl(restriction)
      expect(found).toStrictEqual([["Type", `${RdfVocab.owl.iri}${"Restriction"}`]])
    })
  )

  it.effect(
    "a class under another host is refused by the namespace guard",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const subject = "https://example.com/ontology/Member"
      const found = yield* refusedAsOwl(host)
      expect(found).toStrictEqual([
        ["Namespace", subject],
        ["Namespace", subject]
      ])
    })
  )

  it.effect(
    "requires a local class to be declared in the vocabulary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary } = yield* threadContext
      const { namespace } = vocabulary
      const declaration = (subject: Iri) => `<${subject}> ${at("rdf", "type")} ${at("owl", "Class")} .`
      const missing = `${namespace}AbsentLocalClass`
      const unknown = yield* refusedIn("Owl", declaration(missing), vocabulary)
      const member = yield* refusedIn("Owl", declaration(`${namespace}Member`), vocabulary)
      expect(unknown).toStrictEqual([["Namespace", missing]])
      expect(member).toStrictEqual([])
    })
  )

  it.effect(
    "Gate 3 refuses a foreign datatype on a definition of a known vocabulary term",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary } = yield* threadContext
      const declaration = (iri: Iri) => `<${iri}> a <${term("rdfs", "Datatype")}> .`
      expect(committedOwl).toContain("xsd:date a rdfs:Datatype")
      const other = yield* refusedIn("Owl", declaration(term("xsd", "string")), vocabulary)
      expect(other).toContainEqual(["Namespace", term("xsd", "string")])
      const datatype = "https://example.org/ontology/custom"
      const statement = (iri: Iri): string =>
        `<${vocabulary.namespace}Member> <${term("skos", "definition")}> "A member"^^<${iri}> .`
      const foreign = yield* refusedIn("Owl", statement(datatype), vocabulary)
      const standard = yield* refusedIn("Owl", statement(term("xsd", "string")), vocabulary)
      expect(foreign).toStrictEqual([["Namespace", datatype]])
      expect(standard).toStrictEqual([])
    })
  )

  it.effect(
    "ban 5: membershipOf made inverse functional is refused by the type list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const found = yield* refusedAsOwl(inverseFunctional)
      expect(found).toStrictEqual([["Type", `${RdfVocab.owl.iri}${"InverseFunctionalProperty"}`]])
    })
  )

  it.effect(
    "ban 5: a key on Tenant is refused by the predicate list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const findings = yield* refusedAsOwl(hasKey)
      expect(A.filter(findings, ([rule]) => rule === "Predicate")).toContainEqual([
        "Predicate",
        `${RdfVocab.owl.iri}${"hasKey"}`
      ])
    })
  )

  it.effect.each(["subject", "object"])(
    "Gate 3 refuses an isolated blank %s",
    Effect.fnUntraced(function* (position): Effect.fn.Return<void, S.SchemaError> {
      const { vocabulary } = yield* threadContext
      const node = IriNode.make({ iri: `${vocabulary.namespace}Member` })
      const blank = BlankNode.make({ id: "isolated" })
      const statement = ParsedTriple.make({
        subject: position === "subject" ? blank : node,
        predicate: term("rdfs", "subClassOf"),
        object: position === "object" ? blank : node
      })
      expect(
        constructFindings(ConstructInput.make({ kind: "Owl", vocabulary, statements: [statement] }))
      ).toStrictEqual([
        ConstructFinding.make({ rule: "Blank", about: "_:isolated", detail: "the file holds a blank node" })
      ])
    })
  )

  it.effect(
    "ban 5's near miss: Tenant as a subclass of Organization passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const found = yield* refusedAsOwl(subclass)
      expect(found).toStrictEqual([])
    })
  )

  it.effect(
    "a W3C construct named as an object, not stated, is refused: a property under sameness, a class under a restriction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary } = yield* threadContext
      const refusedObject: {
        (
          predicate: string,
          object: string
        ): (subject: string) => Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused>
        (
          subject: string,
          predicate: string,
          object: string
        ): Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused>
      } = dual(
        3,
        (
          subject: string,
          predicate: string,
          object: string
        ): Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused> =>
          refusedIn("Owl", `<${subject}> <${predicate}> <${object}> .\n`, vocabulary)
      )
      const sameness = `${RdfVocab.owl.iri}${"sameAs"}`
      const restricted = `${RdfVocab.owl.iri}${"Restriction"}`
      const underSameness = yield* refusedObject(
        `${vocabulary.namespace}membershipIn`,
        `${RdfVocab.rdfs.iri}subPropertyOf`,
        sameness
      )
      const underRestriction = yield* refusedObject(
        `${vocabulary.namespace}Tenant`,
        `${RdfVocab.rdfs.iri}subClassOf`,
        restricted
      )
      const ranged = yield* refusedObject(
        `${vocabulary.namespace}recordedAt`,
        `${RdfVocab.rdfs.iri}range`,
        `${RdfVocab.xsd.iri}dateTime`
      )
      expect(underSameness).toStrictEqual([["Namespace", sameness]])
      expect(underRestriction).toStrictEqual([["Namespace", restricted]])
      expect(ranged).toStrictEqual([])
    })
  )

  it.effect(
    "the source of the OWL file is gist's version and no other host",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary } = yield* threadContext
      const sourced = (object: string) =>
        refusedIn("Owl", `<${vocabulary.base}/ontology> <${RdfVocab.dcterms.iri}source> <${object}> .\n`, vocabulary)
      const other = "https://acme.example/gist"
      const fromGist = yield* sourced(vocabulary.gist.versionIri)
      const fromElsewhere = yield* sourced(other)
      expect(fromGist).toStrictEqual([])
      expect(fromElsewhere).toStrictEqual([["Namespace", other]])
    })
  )

  it.effect(
    "a file's lists are its own: the OWL file's statements are refused as the SKOS file and as the graph",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary } = yield* threadContext
      const statements = yield* parseTurtle(vocabulary.base, committedOwl)
      const asSkos = constructFindings(ConstructInput.make({ kind: "Skos", vocabulary, statements }))
      const asGraph = constructFindings(ConstructInput.make({ kind: "Graph", vocabulary, statements }))
      expect(A.some(asSkos, (found) => found.rule === "Predicate")).toBe(true)
      expect(A.some(asSkos, (found) => found.rule === "Namespace")).toBe(true)
      expect(A.some(asGraph, (found) => found.rule === "Type")).toBe(true)
    })
  )
})

describe("the writer", () => {
  it.effect(
    "refuses a predicate its file's order does not hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | S.SchemaError> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const projection = owlProjection(context, source)
      const stray = link(
        `${context.vocabulary.namespace}Tenant`,
        `${RdfVocab.owl.iri}${"sameAs"}`,
        `${context.vocabulary.namespace}Organization`
      )
      const refusal = yield* Effect.flip(
        writeTurtle(Projection.make(Struct.assign(projection, { sections: [...projection.sections, [stray]] })))
      )
      expect(refusal.reason).toContain("is not a predicate this file writes")
    })
  )

  it.effect(
    "refuses a header line that holds a line break, which would end the comment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | S.SchemaError> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const projection = owlProjection(context, source)
      const stated = "<https://example.org/s> <https://example.org/p> <https://example.org/o> ."
      const feed = yield* Effect.flip(
        writeTurtle(Projection.make(Struct.assign(projection, { header: ["GENERATED", `x\n${stated}`] } as const)))
      )
      const carriage = yield* Effect.flip(
        writeTurtle(Projection.make(Struct.assign(projection, { header: ["GENERATED", `x\r${stated}`] } as const)))
      )
      expect([feed.reason, carriage.reason]).toStrictEqual([
        "a header line holds a line break",
        "a header line holds a line break"
      ])
    })
  )

  it.effect(
    "refuses a prefix Turtle does not read: `_` would write a blank node",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | S.SchemaError> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const projection = owlProjection(context, source)
      const refusal = yield* Effect.flip(
        writeTurtle(
          Projection.make(
            Struct.assign(projection, { prefixes: { ...projection.prefixes, _: context.vocabulary.namespace } })
          )
        )
      )
      expect(refusal.reason).toContain("is no prefix Turtle reads")
    })
  )

  it("orders by code point, not by UTF-16 unit: U+FFFD comes before a character outside the basic plane", () => {
    const replacement = "\uFFFD"
    const beyond = "\u{1F600}"
    expect(replacement < beyond).toBe(false)
    expect(A.sort([beyond, replacement, "a", ""], byCodePoint)).toStrictEqual(["", "a", replacement, beyond])
  })

  it("an IRI holds no control character, and a language tag is lower case", () => {
    const iri = Iri.decodeUnknownOption
    expect(S.toJsonSchemaDocument(S.toEncoded(TextNode), { referencePolicy: () => undefined }).schema).toMatchObject({
      properties: {
        language: {
          allOf: [{ description: "The language tag in lower case, such as en: decoding lowers one written EN" }]
        }
      }
    })
    assertNone(iri("https://example.org/a\u0001b"))
    expect(O.isSome(iri("https://example.org/a-b"))).toBe(true)
    expect(
      O.map(TextNode.decodeUnknownOption({ kind: "Text", value: "Hi", language: "en-US" }), (text) => text.language)
    ).toStrictEqual(O.some("en-us"))
    expect(O.isSome(TextNode.decodeUnknownOption({ kind: "Text", value: "Hi", language: "en-us" }))).toBe(true)
    assertNone(TextNode.decodeUnknownOption({ kind: "Text", value: "Hi", language: "english_us" }))
  })

  it.effect(
    "the reader lowers a language tag written in capitals, as the writer writes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused> {
      const read = yield* parseTurtle(
        "https://example.org/thing",
        '<a> <http://www.w3.org/2000/01/rdf-schema#label> "Hi"@EN-us .'
      )
      expect(A.map(read, (triple) => triple.object)).toStrictEqual([
        TextNode.make({ kind: "Text", value: "Hi", language: "en-us" })
      ])
    })
  )

  it.effect(
    "writes an identical object once and declares only the prefix it uses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WriteRefused | TurtleRefused> {
      const subject = "https://example.org/ontology/Member"
      const predicate = "https://example.org/ontology/label"
      const stated = [
        literal(subject, predicate, "first", term("xsd", "string")),
        literal(subject, predicate, "second", term("xsd", "string"))
      ]
      const repeated = literal(subject, predicate, "first", term("xsd", "string"))
      const projection = Projection.make({
        header: ["one", "two"],
        prefixes: { ex: "https://example.org/ontology/", unused: "https://example.org/unused/" },
        sections: [[...stated, repeated]],
        predicates: [predicate]
      })
      const written = yield* writeTurtle(projection)
      const unique = yield* writeTurtle(Projection.make(Struct.assign(projection, { sections: [stated] })))
      const triples = yield* readTurtle("https://example.org", written)
      expect(written).toBe(unique)
      expect(triples).toHaveLength(2)
      expect(A.filter(Str.split(written, "\n"), Str.startsWith("@prefix"))).toStrictEqual([
        "@prefix ex: <https://example.org/ontology/> ."
      ])
    })
  )

  it.effect(
    "uses the longest namespace that leaves a legal local name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WriteRefused> {
      const short = "https://example.org/ontology/"
      const long = `${short}catalog`
      const predicate = `${short}related`
      const written = yield* writeTurtle(
        Projection.make({
          header: ["overlapping namespaces", "a legal local name"],
          prefixes: { ex: short, catalog: long },
          sections: [[link(`${long}Member`, predicate, `${long}1`)]],
          predicates: [predicate]
        })
      )
      expect(written).toBe(
        `# overlapping namespaces\n# a legal local name\n\n@prefix catalog: <${long}> .\n@prefix ex: <${short}> .\n\ncatalog:Member ex:related ex:catalog1 .\n`
      )
    })
  )

  it.effect(
    "writes the same text whatever order it is given the triples in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | WriteRefused> {
      const context = yield* Effect.map(threadContext, ProjectContext.make)
      const projection = owlProjection(context, source)
      const reversed = Struct.assign(projection, { sections: A.map(projection.sections, A.reverse) })
      const straight = yield* writeTurtle(projection)
      const turned = yield* writeTurtle(reversed)
      expect(turned).toBe(straight)
    })
  )
})

// ---------------------------------------------------------------------------------------------------------------
// The party slice's constructs, on an in-memory copy of the kernel's literal
// ---------------------------------------------------------------------------------------------------------------

const strict = { onExcessProperty: "error", errors: "all" } as const

/** The copy decoded strictly, with the prefix the files write its terms with. */
const constructsContext = Effect.map(Vocabulary.decodeEffect(constructsVocabulary, strict), (vocabulary) =>
  ProjectContext.make({ vocabulary, prefix: "inv" })
)

/** What the triples state of one subject, as each predicate and object line, sorted. */
const statedOf: {
  (subject: string): (triples: ReadonlyArray<Triple>) => ReadonlyArray<string>
  (triples: ReadonlyArray<Triple>, subject: string): ReadonlyArray<string>
} = dual(2, (triples: ReadonlyArray<Triple>, subject: string): ReadonlyArray<string> =>
  A.sort(
    A.map(
      A.filter(triples, (triple) => triple.subject === subject),
      (triple) => `<${triple.predicate}> ${ObjectNode.objectLine(triple.object)}`
    ),
    byCodePoint
  )
)

const at: {
  (local: string): (prefix: keyof typeof RdfVocab) => string
  (prefix: keyof typeof RdfVocab, local: string): string
} = dual(2, (prefix: keyof typeof RdfVocab, local: string): string => `<${RdfVocab[prefix].iri}${local}>`)

describe("the projector, for the party slice's constructs", () => {
  it.effect(
    "writes one rdfs:subClassOf per category parent, beside the one parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace, gist } = context.vocabulary
      const owl = Projection.triplesOf(owlProjection(context, source))
      const parentsOf = (key: string) =>
        A.filter(statedOf(owl, `${namespace}${key}`), Str.startsWith(at("rdfs", "subClassOf")))
      expect(parentsOf("Person")).toStrictEqual([
        `${at("rdfs", "subClassOf")} <${namespace}Party>`,
        `${at("rdfs", "subClassOf")} <${gist.namespace}Person>`
      ])
      expect(parentsOf("Organization")).toStrictEqual([
        `${at("rdfs", "subClassOf")} <${namespace}Party>`,
        `${at("rdfs", "subClassOf")} <${gist.namespace}Organization>`
      ])
      // A category with no parent, on the exception list, states none.
      expect(parentsOf("Party")).toStrictEqual([])
    })
  )

  it.effect(
    "writes only the numeric core of document and retirement versions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | WriteRefused> {
      const before = yield* constructsContext
      const { Workspace } = constructsVocabulary.classes
      const withMetadata = yield* Vocabulary.decodeEffect(
        {
          ...constructsVocabulary,
          version: `${constructsVocabulary.version}-rc.1+build.2`,
          classes: {
            ...constructsVocabulary.classes,
            Workspace: {
              ...Workspace,
              deprecation: { ...Workspace.deprecation, since: `${Workspace.deprecation.since}-rc.1+build.2` }
            }
          }
        },
        strict
      )
      const after = ProjectContext.make(Struct.assign(before, { vocabulary: withMetadata }))
      const core = yield* writeTurtle(owlProjection(before, source))
      const withVersionMetadata = yield* writeTurtle(owlProjection(after, source))
      expect(withVersionMetadata).toBe(core)
    })
  )

  it.effect(
    "states a retired class's three, keeps its words and drops its parent and its category parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace } = context.vocabulary
      const owl = Projection.triplesOf(owlProjection(context, source))
      expect(statedOf(owl, `${namespace}Workspace`)).toStrictEqual([
        `${at("dcterms", "isReplacedBy")} <${namespace}Tenant>`,
        `${at("rdf", "type")} ${at("owl", "Class")}`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`,
        `${at("skos", "definition")} "${constructsVocabulary.classes.Workspace.definition}"@en`,
        `${at("skos", "historyNote")} "Deprecated in 0.1.0."@en`,
        `${at("skos", "prefLabel")} "Workspace"@en`
      ])
    })
  )

  it.effect(
    "states a withdrawn property's reason in its history note, with no domain, range or gist link",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace } = context.vocabulary
      const owl = Projection.triplesOf(owlProjection(context, source))
      const reason = constructsVocabulary.datatypeProperties.action.deprecation.reason
      expect(statedOf(owl, `${namespace}action`)).toStrictEqual([
        `${at("rdf", "type")} ${at("owl", "DatatypeProperty")}`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`,
        `${at("skos", "definition")} "${constructsVocabulary.datatypeProperties.action.definition}"@en`,
        `${at("skos", "historyNote")} "Deprecated in 0.1.0. ${reason}"@en`,
        `${at("skos", "prefLabel")} "action"@en`
      ])
    })
  )

  it.effect(
    "drops a retired relation's domain, class range and gist link, and a retired attribute's too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace } = context.vocabulary
      const owl = Projection.triplesOf(owlProjection(context, source))
      const relation = constructsVocabulary.objectProperties.workspaceMembership
      const attribute = constructsVocabulary.datatypeProperties.loggedAt
      expect(statedOf(owl, `${namespace}workspaceMembership`)).toStrictEqual([
        `${at("dcterms", "isReplacedBy")} <${namespace}membershipIn>`,
        `${at("rdf", "type")} ${at("owl", "ObjectProperty")}`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`,
        `${at("skos", "definition")} "${relation.definition}"@en`,
        `${at("skos", "historyNote")} "Deprecated in 0.1.0."@en`,
        `${at("skos", "prefLabel")} "${relation.prefLabel}"@en`
      ])
      expect(statedOf(owl, `${namespace}loggedAt`)).toStrictEqual([
        `${at("dcterms", "isReplacedBy")} <${namespace}recordedAt>`,
        `${at("rdf", "type")} ${at("owl", "DatatypeProperty")}`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`,
        `${at("skos", "definition")} "${attribute.definition}"@en`,
        `${at("skos", "historyNote")} "Deprecated in 0.1.0."@en`,
        `${at("skos", "prefLabel")} "${attribute.prefLabel}"@en`
      ])
    })
  )

  it.effect(
    "drops a retired concept's class assertion and keeps a live one's (decision 33)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace } = context.vocabulary
      const owl = Projection.triplesOf(owlProjection(context, source))
      expect(statedOf(owl, `${namespace}MemberRoleScheme-owner`)).toStrictEqual([
        `${at("dcterms", "isReplacedBy")} <${namespace}MemberRoleScheme-admin>`,
        `${at("rdf", "type")} ${at("owl", "NamedIndividual")}`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`,
        `${at("skos", "historyNote")} "Deprecated in 0.1.0."@en`
      ])
      // The near miss: its live successor is still typed by the class it is an instance of.
      expect(statedOf(owl, `${namespace}MemberRoleScheme-admin`)).toStrictEqual([
        `${at("rdf", "type")} ${at("owl", "NamedIndividual")}`,
        `${at("rdf", "type")} <${namespace}Role>`
      ])
    })
  )

  it.effect(
    "states a retired scheme's and concept's three in the taxonomy, keeping notation and scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace } = context.vocabulary
      const skos = Projection.triplesOf(skosProjection(context, source))
      const owl = Projection.triplesOf(owlProjection(context, source))
      const whole = `${namespace}GrantScopeKindScheme-whole`
      const retired = [
        `${at("dcterms", "isReplacedBy")} <${namespace}GrantScopeKindScheme-organization>`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`,
        `${at("skos", "historyNote")} "Deprecated in 0.1.0."@en`
      ]
      const inTaxonomy = statedOf(skos, whole)
      expect(A.filter(retired, (line) => !A.contains(inTaxonomy, line))).toStrictEqual([])
      expect(A.filter(inTaxonomy, Str.startsWith(at("skos", "notation")))).toStrictEqual([
        `${at("skos", "notation")} "whole"^^${at("xsd", "string")}`
      ])
      expect(A.filter(inTaxonomy, Str.startsWith(at("skos", "inScheme")))).toStrictEqual([
        `${at("skos", "inScheme")} <${namespace}GrantScopeKindScheme>`
      ])
      // The concept is an individual of the OWL file too, and says it is retired there.
      expect(statedOf(owl, whole)).toStrictEqual([
        retired[0],
        `${at("rdf", "type")} ${at("owl", "NamedIndividual")}`,
        retired[1],
        retired[2]
      ])
      expect(
        A.filter(statedOf(skos, `${namespace}AccessLevelScheme`), (line) =>
          A.some([at("owl", "deprecated"), at("dcterms", "isReplacedBy")], (predicate) =>
            Str.startsWith(predicate)(line)
          )
        )
      ).toStrictEqual([
        `${at("dcterms", "isReplacedBy")} <${namespace}MemberRoleScheme>`,
        `${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`
      ])
    })
  )

  it.effect(
    "declares the two annotation properties of a retirement only in a file that states one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const thread = yield* Effect.map(threadContext, ProjectContext.make)
      const declared = (projected: ReadonlyArray<Triple>) =>
        A.filter(
          A.map(
            A.filter(
              projected,
              (triple) =>
                Triple.lineOf(triple) === `<${triple.subject}> ${at("rdf", "type")} ${at("owl", "AnnotationProperty")}`
            ),
            (triple) => triple.subject
          ),
          (subject) => A.contains([`${RdfVocab.skos.iri}historyNote`, `${RdfVocab.dcterms.iri}isReplacedBy`], subject)
        )
      expect(declared(Projection.triplesOf(owlProjection(context, source)))).toStrictEqual([
        `${RdfVocab.skos.iri}historyNote`,
        `${RdfVocab.dcterms.iri}isReplacedBy`
      ])
      expect(declared(Projection.triplesOf(owlProjection(thread, source)))).toStrictEqual([])
      // A vocabulary whose only retired term is a scheme: the OWL file writes no scheme, so it declares neither, and
      // the SKOS file alone states the retirement.
      const schemeOnly = yield* Vocabulary.decodeEffect(
        {
          ...kernelVocabulary,
          schemes: {
            ...kernelVocabulary.schemes,
            AccessLevelScheme: {
              ...constructsVocabulary.schemes.AccessLevelScheme,
              concepts: {
                full: {
                  prefLabel: constructsVocabulary.schemes.AccessLevelScheme.concepts.full.prefLabel,
                  definition: constructsVocabulary.schemes.AccessLevelScheme.concepts.full.definition,
                  ratification: { decision: 33 }
                }
              }
            }
          }
        },
        strict
      )
      const retiredScheme = ProjectContext.make(Struct.assign(thread, { vocabulary: schemeOnly }))
      expect(declared(Projection.triplesOf(owlProjection(retiredScheme, source)))).toStrictEqual([])
      expect(
        A.filter(
          statedOf(
            Projection.triplesOf(skosProjection(retiredScheme, source)),
            `${schemeOnly.namespace}AccessLevelScheme`
          ),
          Str.startsWith(at("owl", "deprecated"))
        )
      ).toStrictEqual([`${at("owl", "deprecated")} "true"^^${at("xsd", "boolean")}`])
    })
  )

  it.effect(
    "writes rdfs:subPropertyOf to a gist property and declares that property, with nothing more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { namespace, gist } = context.vocabulary
      const owl = Projection.triplesOf(owlProjection(context, source))
      const under = (key: string) =>
        A.filter(statedOf(owl, `${namespace}${key}`), Str.startsWith(at("rdfs", "subPropertyOf")))
      expect(under("grantScope")).toStrictEqual([`${at("rdfs", "subPropertyOf")} <${gist.namespace}isCategorizedBy>`])
      expect(under("recordedAt")).toStrictEqual([`${at("rdfs", "subPropertyOf")} <${gist.namespace}plantedAttribute>`])
      // Decision 16: the gist property is declared, and its domain and range, which the list holds, are not written.
      expect(statedOf(owl, `${gist.namespace}isCategorizedBy`)).toStrictEqual([
        `${at("rdf", "type")} ${at("owl", "ObjectProperty")}`
      ])
      expect(statedOf(owl, `${gist.namespace}plantedAttribute`)).toStrictEqual([
        `${at("rdf", "type")} ${at("owl", "DatatypeProperty")}`
      ])
    })
  )

  it.effect(
    "writes no kind tag, identity criterion or ratification, in either file (decision 19)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const { vocabulary } = context
      const criteria = A.filterMap(
        R.values(vocabulary.classes),
        Filter.fromPredicateOption((entry) =>
          O.flatMap(entry.identity, (identity) =>
            IdentityCriterion.guards.Stated(identity) ? O.some(identity.criterion) : O.none()
          )
        )
      )
      const tags = A.dedupe(R.collect(vocabulary.classes, (_key, entry) => entry.tag))
      const values = A.map(
        [
          ...Projection.triplesOf(owlProjection(context, source)),
          ...Projection.triplesOf(skosProjection(context, source))
        ],
        Triple.lineOf
      )
      expect(A.length(criteria)).toBeGreaterThan(0)
      expect(A.filter(values, (line) => A.some(criteria, (criterion) => Str.includes(criterion)(line)))).toStrictEqual(
        []
      )
      // A tag is a PascalCase word, and Role is also a class with that label and Event a gist class: a tag written out
      // would be a literal or an IRI in the vocabulary's namespace, for a tag that names no class here.
      const written = (line: string) =>
        A.some(
          A.filter(tags, (tag) => !R.has(vocabulary.classes, tag)),
          (tag) => Str.includes(`"${tag}"`)(line) || Str.endsWith(`<${vocabulary.namespace}${tag}>`)(line)
        )
      expect(A.filter(values, written)).toStrictEqual([])
      expect(A.filter(values, Str.includes("atification"))).toStrictEqual([])
    })
  )

  it.effect(
    "writes each file of the copy as text that reads back whole and that gate 3 finds nothing in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused | WriteRefused> {
      const context = yield* constructsContext
      const { vocabulary } = context
      for (const [kind, projection] of [
        ["Owl", owlProjection(context, source)],
        ["Skos", skosProjection(context, source)]
      ] as const) {
        const written = yield* writeTurtle(projection)
        const readBack = yield* readTurtle(vocabulary.base, written)
        const result = reparse(Projection.triplesOf(projection), readBack)
        expect([kind, result.missing, result.extra]).toStrictEqual([kind, [], []])
        const statements = yield* parseTurtle(vocabulary.base, written)
        expect([kind, named(constructFindings(ConstructInput.make({ kind, vocabulary, statements })))]).toStrictEqual([
          kind,
          []
        ])
        // Turtle's own boolean, as decision 33 writes it.
        expect(Str.includes("owl:deprecated true")(written)).toBe(true)
      }
    })
  )

  it.effect(
    "writes a boolean and a date-time of a graph so that they read back as written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused | WriteRefused> {
      const context = yield* constructsContext
      const { vocabulary } = context
      const member = `${vocabulary.base}/fixture/Member/test_Held`
      const entry = `${vocabulary.base}/fixture/AuditEntry/test_Entry`
      const graph = [
        literal(member, `${vocabulary.namespace}onHold`, "false", `${RdfVocab.xsd.iri}boolean`),
        literal(entry, `${vocabulary.namespace}recordedAt`, "2026-11-01T09:00:00Z", `${RdfVocab.xsd.iri}dateTime`),
        literal(
          entry,
          `${vocabulary.namespace}recordedAt`,
          "2026-11-02T10:30:00.250+01:00",
          `${RdfVocab.xsd.iri}dateTime`
        )
      ]
      const projection = graphProjection(context, "a planted graph", graph)
      const written = yield* writeTurtle(projection)
      expect(Str.includes("inv:onHold false")(written)).toBe(true)
      expect(Str.includes('"2026-11-01T09:00:00Z"^^xsd:dateTime')(written)).toBe(true)
      const readBack = yield* readTurtle(vocabulary.base, written)
      const result = reparse(graph, readBack)
      expect([result.missing, result.extra]).toStrictEqual([[], []])
      const statements = yield* parseTurtle(vocabulary.base, written)
      expect(named(constructFindings(ConstructInput.make({ kind: "Graph", vocabulary, statements })))).toStrictEqual([])
    })
  )

  it.effect(
    "refuses decomposed typed and language-tagged text, and round-trips NFC",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | WriteRefused | TurtleRefused> {
      const context = yield* constructsContext
      const subject = `${context.vocabulary.base}/fixture/Member/test_Nfc`
      const predicate = `${context.vocabulary.namespace}name`
      const decomposed = "e\u0301"
      const precomposed = "é"
      const statements = (value: string) => [
        literal(subject, predicate, value, term("xsd", "string")),
        text(subject, predicate, value, "en")
      ]
      for (const triple of statements(decomposed)) {
        const refused = yield* Effect.flip(writeTurtle(graphProjection(context, "a planted graph", [triple]))).pipe(
          Effect.orDie
        )
        expect(refused.reason).toBe(`a value of ${subject} is not NFC`)
      }
      const expected = statements(precomposed)
      const written = yield* writeTurtle(graphProjection(context, "a planted graph", expected))
      const readBack = yield* readTurtle(context.vocabulary.base, written)
      const result = reparse(expected, readBack)
      expect([result.missing, result.extra]).toEqual([[], []])
    })
  )

  it.effect(
    "refuses the first invalid header, prefix or triple check in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const context = yield* constructsContext
      const subject = `${context.vocabulary.base}/fixture/Member/test_Order`
      const predicate = `${context.vocabulary.namespace}onHold`
      const malformed = literal(subject, predicate, "e\u0301", term("xsd", "boolean"))
      const badWord = literal(subject, predicate, "1", term("xsd", "boolean"))
      const projection = graphProjection(context, "a planted graph", [malformed, badWord])
      const prefixes = { ...projection.prefixes, _: context.vocabulary.namespace, "Z-": context.vocabulary.namespace }
      const refuse = (input: Projection) => Effect.flip(writeTurtle(input)).pipe(Effect.orDie)

      const header = yield* refuse(
        Projection.make(Struct.assign(projection, { header: ["one\n", "two\r"], prefixes } as const))
      )
      expect(header.reason).toBe("a header line holds a line break")
      const prefix = yield* refuse(Projection.make(Struct.assign(projection, { prefixes })))
      expect(prefix.reason).toBe("_ is no prefix Turtle reads: a letter, then letters and digits")
      const unknown = yield* refuse(Projection.make(Struct.assign(projection, { predicates: [] })))
      expect(unknown.reason).toBe(`${predicate} is not a predicate this file writes`)
      const nfc = yield* refuse(projection)
      expect(nfc.reason).toBe(`a value of ${subject} is not NFC`)
      const lexical = yield* refuse(Projection.make(Struct.assign(projection, { sections: [[badWord], [malformed]] })))
      expect(lexical.reason).toBe(`a value of ${subject} is no boolean the files write: "1" is neither true nor false`)
    })
  )

  it.effect(
    "planted: the writer refuses a boolean that is neither true nor false, and a day given as a date-time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | S.SchemaError | WriteRefused> {
      const context = yield* constructsContext
      const { vocabulary } = context
      const member = `${vocabulary.base}/fixture/Member/test_Held`
      const refusal: {
        (value: string, datatype: string): (predicate: string) => Effect.Effect<string, string>
        (predicate: string, value: string, datatype: string): Effect.Effect<string, string>
      } = dual(
        3,
        Effect.fn("refusal")(function* (
          predicate: string,
          value: string,
          datatype: string
        ): Effect.fn.Return<string, string> {
          const projection = graphProjection(context, "a planted graph", [
            literal(member, `${vocabulary.namespace}${predicate}`, value, `${RdfVocab.xsd.iri}${datatype}`)
          ])
          const refused = yield* Effect.flip(writeTurtle(projection))
          return refused.reason
        })
      )
      const word = yield* refusal("onHold", "yes", "boolean")
      const digit = yield* refusal("onHold", "1", "boolean")
      const day = yield* refusal("recordedAt", "2026-11-01", "dateTime")
      const hour = yield* refusal("recordedAt", "2026-11-01T9:00:00Z", "dateTime")
      expect([word, digit]).toStrictEqual([
        `a value of ${member} is no boolean the files write: "yes" is neither true nor false`,
        `a value of ${member} is no boolean the files write: "1" is neither true nor false`
      ])
      expect([day, hour]).toStrictEqual([
        `a value of ${member} is no xsd:dateTime: "2026-11-01"`,
        `a value of ${member} is no xsd:dateTime: "2026-11-01T9:00:00Z"`
      ])
      // XML Schema 1.1 part 2, section 3.3.7.2: a day past its month's end, and 29 February outside a leap year.
      const pastEnd = A.make(
        "2026-02-30T00:00:00Z",
        "2026-04-31T00:00:00Z",
        "2026-02-29T00:00:00Z",
        "1900-02-29T00:00:00Z",
        "-10100-02-29T00:00:00Z",
        "+12000-02-29T00:00:00Z",
        "2024-02-29T12:03:04+14:01"
      )
      const refused = yield* Effect.forEach(pastEnd, (value) => refusal("recordedAt", value, "dateTime"), {
        concurrency: 1
      })
      expect(refused).toStrictEqual(A.map(pastEnd, (value) => `a value of ${member} is no xsd:dateTime: "${value}"`))
      // The near miss: the last day of each, and 29 February of a leap year, a year of 400 among them.
      const lastDays = A.make(
        "2026-04-30T00:00:00Z",
        "2026-12-31T23:59:59Z",
        "2024-02-29T00:00:00Z",
        "2000-02-29T00:00:00Z",
        "-12000-02-29T00:00:00Z",
        "12000-02-29T00:00:00Z",
        "2024-02-29T12:03:04.25",
        "2024-02-29T24:00:00.00",
        "2024-02-29T12:03:04+14:00"
      )
      const written = yield* writeTurtle(
        graphProjection(
          context,
          "a planted graph",
          A.map(lastDays, (value) =>
            literal(member, `${vocabulary.namespace}recordedAt`, value, `${RdfVocab.xsd.iri}dateTime`)
          )
        )
      )
      expect(A.filter(lastDays, (value) => !Str.includes(`"${value}"^^xsd:dateTime`)(written))).toStrictEqual([])
    })
  )
})

describe("gate 3, for the party slice's constructs", () => {
  it.effect(
    "planted: a retirement's three predicates are refused in the graph file, whose list lacks them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary: copy } = yield* constructsContext
      const { namespace } = copy
      const subject = `<${namespace}Workspace>`
      const retirement = A.join(
        [
          `${subject} ${at("owl", "deprecated")} true .`,
          `${subject} ${at("dcterms", "isReplacedBy")} <${namespace}Tenant> .`,
          `${subject} ${at("skos", "historyNote")} "Deprecated in 0.1.0."@en .`,
          ""
        ],
        "\n"
      )
      const asGraph = yield* refusedIn("Graph", retirement, copy)
      const asOwl = yield* refusedIn("Owl", retirement, copy)
      const asSkos = yield* refusedIn("Skos", retirement, copy)
      expect(asGraph).toStrictEqual([
        ["Predicate", `${RdfVocab.owl.iri}deprecated`],
        ["Predicate", `${RdfVocab.dcterms.iri}isReplacedBy`],
        ["Predicate", `${RdfVocab.skos.iri}historyNote`]
      ])
      // The near miss: the OWL file and the SKOS file each hold all three.
      expect([asOwl, asSkos]).toStrictEqual([[], []])
    })
  )

  it.effect(
    "planted: a gist subject typed a property is refused while the gist list lacks it, or holds the other kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary: copy } = yield* constructsContext
      const { vocabulary: kernel } = yield* threadContext
      const { gist } = copy
      const typed: {
        (kind: string): (name: string) => string
        (name: string, kind: string): string
      } = dual(
        2,
        (name: string, kind: string): string => `<${gist.namespace}${name}> ${at("rdf", "type")} ${at("owl", kind)} .\n`
      )
      const relation = `${gist.namespace}isCategorizedBy`
      const attribute = `${gist.namespace}plantedAttribute`
      // The kernel's list holds `isCategorizedBy` and `isAbout` (decision 176), not the copy's planted attribute.
      const unlisted = yield* refusedIn("Owl", typed("plantedAttribute", "DatatypeProperty"), kernel)
      const asAttribute = yield* refusedIn("Owl", typed("isCategorizedBy", "DatatypeProperty"), copy)
      const asRelation = yield* refusedIn("Owl", typed("plantedAttribute", "ObjectProperty"), copy)
      expect([unlisted, asAttribute, asRelation]).toStrictEqual([
        [["Namespace", attribute]],
        [["Namespace", relation]],
        [["Namespace", attribute]]
      ])
      // The near miss: each declared as the kind the copy's list gives it, and the kernel's relation as the kernel's.
      const relationDeclared = yield* refusedIn("Owl", typed("isCategorizedBy", "ObjectProperty"), copy)
      const attributeDeclared = yield* refusedIn("Owl", typed("plantedAttribute", "DatatypeProperty"), copy)
      const kernelDeclared = yield* refusedIn("Owl", typed("isCategorizedBy", "ObjectProperty"), kernel)
      expect([relationDeclared, attributeDeclared, kernelDeclared]).toStrictEqual([[], [], []])
    })
  )

  it.effect(
    "planted: a listed gist property's domain, range or own gist parent is refused (decision 16)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | TurtleRefused> {
      const { vocabulary: copy } = yield* constructsContext
      const attribute = `${copy.gist.namespace}plantedAttribute`
      const ranged = `<${attribute}> ${at("rdfs", "range")} ${at("xsd", "dateTime")} .\n`
      const domained = `<${attribute}> ${at("rdfs", "domain")} <${copy.gist.namespace}Content> .\n`
      // decision: 2026-11-26-defer-gist-property-parent-triples
      const parented = `<${attribute}> ${at("rdfs", "subPropertyOf")} <${copy.gist.namespace}atDateTime> .\n`
      const range = yield* refusedIn("Owl", ranged, copy)
      const domain = yield* refusedIn("Owl", domained, copy)
      const parent = yield* refusedIn("Owl", parented, copy)
      // Each is refused twice: the gist name is no class on the list, and a gist subject carries no domain, range or
      // property parent.
      expect([range, domain, parent]).toStrictEqual([
        [
          ["Namespace", attribute],
          ["Namespace", attribute]
        ],
        [
          ["Namespace", attribute],
          ["Namespace", attribute]
        ],
        [
          ["Namespace", attribute],
          ["Namespace", attribute]
        ]
      ])
    })
  )
})

describe("ParsedTriple subjects on the wire", () => {
  const iri = "https://example.org/member"
  const predicate = term("rdfs", "label")
  const object = IriNode.make({ iri })
  const asserts = new TestSchema.Asserts(ParsedTriple)

  it.effect(
    "accepts a named subject and a blank subject",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const named = ParsedTriple.make({ subject: object, predicate, object })
      const blank = ParsedTriple.make(Struct.assign(named, { subject: BlankNode.make({ id: "b1" }) }))
      yield* asserts.decoding().succeedEffect(named)
      yield* asserts.decoding().succeedEffect(blank)
    })
  )

  it.effect(
    "refuses typed literals and language-tagged text as subjects",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ParsedTriple> {
      const decode = ParsedTriple.decodeUnknownEffect
      const subjects = [
        { kind: "Literal", value: "words", datatype: term("xsd", "string") },
        { kind: "Text", value: "words", language: "en" }
      ]
      for (const subject of subjects) {
        const failure = yield* decode({ subject, predicate, object }).pipe(Effect.flip)
        expect(failure).toBeInstanceOf(S.SchemaError)
      }
    })
  )
})
