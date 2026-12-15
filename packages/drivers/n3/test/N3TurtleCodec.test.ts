import { expect, it, vi } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { constVoid } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { Writer } from "n3"

import type { N3ParseTurtleResult, N3SerializeTurtleResult } from "@beep/n3/N3"
import { N3ParseTurtleRequest, N3SerializeTurtleRequest, N3TurtleCodec, N3TurtleCodecLive } from "@beep/n3/N3"
import type { N3TurtleCodecError } from "@beep/n3/N3Error"
import { N3TurtleCodecErrorReason } from "@beep/n3/N3Error"
import {
  Literal,
  MakeQuadOptionsInput,
  PrefixMap,
  makeBlankNode,
  makeDataset,
  makeLiteral,
  makeNamedNode,
  makeQuad
} from "@beep/rdf/Rdf"
import { RDF_NAMESPACE } from "@beep/rdf/Vocab/Rdf"
import { XSD_DOUBLE } from "@beep/rdf/Vocab/Xsd"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $T } from "./support/identity.ts"

const Prefixes = PrefixMap.pipe(
  $T.annotate("Prefixes", { description: "The prefixes a test hands the codec or expects back from it." }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

class WriterRefused extends S.TaggedError<WriterRefused, { readonly brand: unique symbol }>($T.id("WriterRefused"))(
  "WriterRefused",
  { message: S.String },
  { description: "The failure a stubbed N3 writer hands its end callback." }
) {}

it.layer(N3TurtleCodecLive)("N3TurtleCodec", (it) => {
  it.effect(
    "parses and serializes Turtle over @beep/rdf values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3TurtleCodecError | S.SchemaError, N3TurtleCodec> {
      const source = `
          @prefix ex: <https://example.test/> .
          ex:alice ex:name "Alice" .
        `
      const codec = yield* N3TurtleCodec
      const parsed = yield* codec.parse(N3ParseTurtleRequest.make({ source }))
      const serialized = yield* codec.serialize(
        N3SerializeTurtleRequest.make({ dataset: parsed.dataset, prefixes: parsed.prefixes })
      )
      const expected = yield* Prefixes.decodeEffect({ ex: "https://example.test/" })

      strictEqual(HashSet.size(parsed.dataset.quads), 1)
      deepStrictEqual(parsed.prefixes, expected)
      expect(serialized.source).toContain("@prefix ex:")
      expect(serialized.source).toContain("ex:alice")
      expect(serialized.source).toContain("Alice")
    })
  )

  it.effect(
    "serializes one quad set byte-identically whatever its insertion order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3TurtleCodecError | S.SchemaError, N3TurtleCodec> {
      const alice = makeNamedNode("https://example.test/alice")
      const bob = makeNamedNode("https://example.test/bob")
      const name = makeNamedNode("https://example.test/name")
      const quads = [
        makeQuad(alice, name, makeLiteral("Alice")),
        makeQuad(bob, name, Literal.langTagged("Bob", "EN")),
        makeQuad(alice, makeNamedNode("https://example.test/knows"), bob)
      ]
      const codec = yield* N3TurtleCodec
      const prefixes = yield* Prefixes.decodeEffect({ ex: "https://example.test/" })
      const forward = yield* codec.serialize(N3SerializeTurtleRequest.make({ dataset: makeDataset(quads), prefixes }))
      const backward = yield* codec.serialize(
        N3SerializeTurtleRequest.make({ dataset: makeDataset(A.reverse(quads)), prefixes })
      )
      const reparsed = yield* codec.parse(N3ParseTurtleRequest.make({ source: forward.source }))

      strictEqual(backward.source, forward.source)
      assertTrue(Eq.equals(reparsed.dataset, makeDataset(quads)))
    })
  )

  it.effect(
    "lowercases language tags and refuses a direction-tagged literal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3TurtleCodecError | N3ParseTurtleResult, N3TurtleCodec> {
      const codec = yield* N3TurtleCodec
      const tagged = yield* codec.parse(
        N3ParseTurtleRequest.make({ source: '<https://example.test/a> <https://example.test/p> "x"@EN .' })
      )
      const directed = yield* codec
        .parse(N3ParseTurtleRequest.make({ source: '<https://example.test/a> <https://example.test/p> "x"@en--ltr .' }))
        .pipe(Effect.flip)
      const expected = makeDataset([
        makeQuad(
          makeNamedNode("https://example.test/a"),
          makeNamedNode("https://example.test/p"),
          Literal.langTagged("x", "en")
        )
      ])

      assertTrue(Eq.equals(tagged.dataset, expected))
      assertTrue(N3TurtleCodecErrorReason.is.ParseFailed(directed.reason))
    })
  )

  it.effect(
    "round-trips the default Turtle prefix",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3TurtleCodecError | S.SchemaError, N3TurtleCodec> {
      const source = `
          @prefix : <https://example.test/> .
          :alice :name "Alice" .
        `
      const codec = yield* N3TurtleCodec
      const parsed = yield* codec.parse(N3ParseTurtleRequest.make({ source }))
      const serialized = yield* codec.serialize(
        N3SerializeTurtleRequest.make({ dataset: parsed.dataset, prefixes: parsed.prefixes })
      )
      const expected = yield* Prefixes.decodeEffect({ "": "https://example.test/" })

      deepStrictEqual(parsed.prefixes, expected)
      expect(serialized.source).toContain("@prefix :")
      expect(serialized.source).toContain(":alice")
    })
  )

  it.effect(
    "serializes standard RDF reification datasets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3TurtleCodecError | S.SchemaError, N3TurtleCodec> {
      const subject = makeNamedNode("https://example.test/alice")
      const predicate = makeNamedNode("https://example.test/name")
      const object = makeLiteral("Alice")
      const statement = makeBlankNode("confidence-statement")
      const dataset = makeDataset([
        makeQuad(subject, predicate, object),
        makeQuad(statement, makeNamedNode(`${RDF_NAMESPACE}type`), makeNamedNode(`${RDF_NAMESPACE}Statement`)),
        makeQuad(statement, makeNamedNode(`${RDF_NAMESPACE}subject`), subject),
        makeQuad(statement, makeNamedNode(`${RDF_NAMESPACE}predicate`), predicate),
        makeQuad(statement, makeNamedNode(`${RDF_NAMESPACE}object`), object),
        makeQuad(statement, makeNamedNode("https://example.test/confidence"), Literal.typed("0.8", XSD_DOUBLE.value))
      ])
      const codec = yield* N3TurtleCodec
      const prefixes = yield* Prefixes.decodeEffect({ rdf: RDF_NAMESPACE })
      const serialized = yield* codec.serialize(N3SerializeTurtleRequest.make({ dataset, prefixes }))

      expect(serialized.source).toContain("rdf:Statement")
      expect(serialized.source).toContain("rdf:subject")
      expect(serialized.source).toContain("0.8")
    })
  )

  it.effect(
    "rejects named graph quads for Turtle serialization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3SerializeTurtleResult, N3TurtleCodec> {
      const dataset = makeDataset([
        makeQuad(
          makeNamedNode("https://example.test/alice"),
          makeNamedNode("https://example.test/name"),
          MakeQuadOptionsInput.make({
            object: makeLiteral("Alice"),
            graph: makeNamedNode("https://example.test/graph")
          })
        )
      ])
      const codec = yield* N3TurtleCodec
      const error = yield* codec.serialize(N3SerializeTurtleRequest.make({ dataset })).pipe(Effect.flip)

      assertTrue(N3TurtleCodecErrorReason.is.UnsupportedGraph(error.reason))
    })
  )

  it.effect(
    "propagates writer callback errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, N3SerializeTurtleResult, N3TurtleCodec | Scope.Scope> {
      const writerFailure = WriterRefused.make({ message: "writer callback failed" })
      yield* Effect.acquireRelease(
        Effect.sync(() =>
          vi.spyOn(Writer.prototype, "end").mockImplementation((done) =>
            O.match(O.fromUndefinedOr(done), {
              onNone: constVoid,
              onSome: (end) => end(writerFailure, "")
            })
          )
        ),
        (spy) => Effect.sync(() => spy.mockRestore())
      )
      const codec = yield* N3TurtleCodec
      const error = yield* codec
        .serialize(N3SerializeTurtleRequest.make({ dataset: makeDataset([]) }))
        .pipe(Effect.flip)

      strictEqual(error.message, "writer callback failed")
      assertTrue(N3TurtleCodecErrorReason.is.SerializeFailed(error.reason))
    }),
    { concurrent: false }
  )
})
