import { expect, it } from "@effect/vitest"
import { assertEquals } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { instanceIri } from "@beep/rdf/InstanceIri"
import type { Dataset } from "@beep/rdf/Rdf"
import { Literal, Quad, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
import type { SourceTextEntityError } from "@beep/rdf/SourceTextEntity"
import { SourceTextEntityRefused, fromDataset, toDataset } from "@beep/rdf/SourceTextEntity"
import { mintCaptureId } from "@beep/text/Capture"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

const textTerm = (name: string) => makeNamedNode(`https://beep-effect.com/ns/text/${name}`)

const scopeRef = "matter:example"

const encoded: SourceTextIdentity.Encoded = {
  scopeRef,
  sourceRef: "source:example",
  locator: "documents/source.txt",
  sourceDigest: `sha256:${Str.repeat(64)("a")}`,
  textDigest: `sha256:${Str.repeat(64)("b")}`,
  extractor: { name: "utf8", version: "1" },
  normalizationVersion: "1"
}

const decodeIdentity = S.decodeEffect(SourceTextIdentity)

const quadsOf = (dataset: Dataset): ReadonlyArray<Quad> => A.fromIterable(dataset.quads)

const withoutPredicate = (options: { readonly dataset: Dataset; readonly name: string }): Dataset =>
  makeDataset(A.filter(quadsOf(options.dataset), (quad) => quad.predicate.value !== textTerm(options.name).value))

const replacing = (options: {
  readonly dataset: Dataset
  readonly name: string
  readonly object: Quad["object"]
}): Dataset =>
  makeDataset(
    A.map(quadsOf(options.dataset), (quad) =>
      quad.predicate.value === textTerm(options.name).value
        ? Quad.make({ subject: quad.subject, predicate: quad.predicate, object: options.object, graph: quad.graph })
        : quad
    )
  )

const isSourceTextEntityRefused = S.is(SourceTextEntityRefused)

const refusal = (options: { readonly dataset: Dataset; readonly scope?: string }) =>
  O.match(O.fromUndefinedOr(options.scope), {
    onNone: () => fromDataset(scopeRef)(options.dataset),
    onSome: (scope) => fromDataset(scope)(options.dataset)
  }).pipe(
    Effect.flip,
    Effect.map((error) => (isSourceTextEntityRefused(error) ? error.reason : "OtherError"))
  )

it.layer(Digest.layerWebCrypto)("@beep/rdf/SourceTextEntity", (it) => {
  it.effect(
    "projects to a prov:Entity at the capture id and round-trips under the same scope",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SourceTextEntityError | S.SchemaError, Digest.Digest> {
      const identity = yield* decodeIdentity(encoded)
      const dataset = yield* toDataset(identity)
      const captureId = yield* mintCaptureId(identity)
      const subjects = HashSet.map(dataset.quads, (quad) => quad.subject.value)
      expect(A.fromIterable(subjects)).toStrictEqual([instanceIri(captureId)])
      expect(HashSet.size(dataset.quads)).toBe(9)
      const decoded = yield* fromDataset(scopeRef)(dataset)
      assertEquals(decoded, identity)
    })
  )

  it.effect(
    "refuses a tampered digest and a decode under another scope",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SourceTextEntityError | S.SchemaError | SourceTextIdentity,
      Digest.Digest
    > {
      const identity = yield* decodeIdentity(encoded)
      const dataset = yield* toDataset(identity)
      const tampered = replacing({
        dataset,
        name: "sourceDigest",
        object: makeLiteral(`sha256:${Str.repeat(64)("c")}`)
      })
      const malformed = replacing({ dataset, name: "sourceDigest", object: makeLiteral("not-a-digest") })
      const typed = replacing({
        dataset,
        name: "sourceRef",
        object: Literal.typed("source:example", "https://example.test/type")
      })
      const reasons = yield* Effect.all(
        [
          refusal({ dataset: tampered }),
          refusal({ dataset, scope: "matter:other" }),
          refusal({ dataset: malformed }),
          refusal({ dataset: typed })
        ],
        { concurrency: 1 }
      )
      expect(reasons).toStrictEqual([
        "IntegrityMismatch",
        "IntegrityMismatch",
        "IntegrityMismatch",
        "IntegrityMismatch"
      ])
    })
  )

  it.effect(
    "refuses missing, repeated and unknown quads",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SourceTextEntityError | S.SchemaError | SourceTextIdentity,
      Digest.Digest
    > {
      const identity = yield* decodeIdentity(encoded)
      const dataset = yield* toDataset(identity)
      const captureId = yield* mintCaptureId(identity)
      const subject = makeNamedNode(instanceIri(captureId))
      const extra = makeDataset([...quadsOf(dataset), makeQuad(subject, textTerm("unknown"), makeLiteral("x"))])
      const repeated = makeDataset([...quadsOf(dataset), makeQuad(subject, textTerm("locator"), makeLiteral("b.txt"))])
      const noEntity = makeDataset(
        A.filter(quadsOf(dataset), (quad) => quad.object.value !== "http://www.w3.org/ns/prov#Entity")
      )
      const reasons = yield* Effect.all(
        [
          refusal({ dataset: withoutPredicate({ dataset, name: "locator" }) }),
          refusal({ dataset: repeated }),
          refusal({ dataset: extra }),
          refusal({ dataset: noEntity })
        ],
        { concurrency: 1 }
      )
      expect(reasons).toStrictEqual(["MissingField", "DuplicateField", "UnknownQuad", "MissingField"])
    })
  )

  it.effect(
    "refuses a dataset with no capture subject or two",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SourceTextEntityError | S.SchemaError | SourceTextIdentity,
      Digest.Digest
    > {
      const identity = yield* decodeIdentity(encoded)
      const dataset = yield* toDataset(identity)
      const otherIdentity = yield* decodeIdentity({ ...encoded, sourceRef: "source:other" })
      const other = yield* toDataset(otherIdentity)
      const reasons = yield* Effect.all(
        [
          refusal({
            dataset: makeDataset(
              A.filter(quadsOf(dataset), (quad) => quad.object.value !== textTerm("SourceTextCapture").value)
            )
          }),
          refusal({ dataset: makeDataset([...quadsOf(dataset), ...quadsOf(other)]) })
        ],
        { concurrency: 1 }
      )
      expect(reasons).toStrictEqual(["NotACapture", "NotACapture"])
      expect(SourceTextEntityRefused.make({ reason: "NotACapture" }).reason).toBe("NotACapture")
    })
  )
})
