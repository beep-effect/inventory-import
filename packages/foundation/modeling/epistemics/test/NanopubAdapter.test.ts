import { expect, expectTypeOf, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as Hex from "effect/encoding/Hex"

import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
import { makeClaimArrows } from "@beep/epistemics/ClaimCore"
import { ClaimId, makeClaimCore } from "@beep/epistemics/ClaimCoreSchema"
import type { NanopubId, NanopubIris } from "@beep/epistemics/rdf/NanopubCodec"
import {
  NanopubAgentPreimage,
  NanopubForeign,
  NanopubNormalizeResult,
  NanopubPreimage,
  NanopubRefused,
  PublicationMetadata,
  makeNanopubCodec,
  mintNanopubId,
  nanopubIris
} from "@beep/epistemics/rdf/NanopubCodec"
import { IRI } from "@beep/iri/Iri"
import type { PreimageGoldenError, PreimageMintError } from "@beep/jsonc/Mint"
import * as Rdf from "@beep/rdf/Rdf"
import { iri, mint } from "@beep/rdf/Registry"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { OccurrenceId } from "@beep/text/Occurrence"

import { Claims, Core, activity, arrows, coreAt } from "./support/Claims.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { $T } from "./support/identity.ts"

const codec = makeNanopubCodec({ binding: Claims })

type Publication = InstanceType<typeof codec.NanopubPublication>

type Decoded = Effect.Success<ReturnType<typeof codec.decode>>

type Accepted = Extract<Decoded, { readonly _tag: "Accepted" }>

type Failure =
  | Effect.Error<ReturnType<typeof arrows.mint>>
  | Effect.Error<ReturnType<typeof codec.encode>>
  | Effect.Error<ReturnType<typeof codec.decode>>
  | PreimageMintError

interface Published {
  readonly publication: Publication
  readonly dataset: Rdf.Dataset
  readonly iris: NanopubIris
  readonly id: NanopubId
}

const samePublication = S.toEquivalence(codec.NanopubPublication)

const isDecodeResult = S.is(codec.NanopubDecodeResult)

const normalizedOf = O.liftPredicate(NanopubNormalizeResult.guards.Normalized)

const occurrence = (hex: string) => OccurrenceId.make(`sha256:${Str.repeat(64)(hex)}`)

const node = (value: string) => Rdf.makeNamedNode(value)

const publisher = IRI.make("https://example.org/publisher")

const generatedDigest = Sha256PrefixedDigest.make(`sha256:${Str.repeat(64)("d")}`)

const metadataWith = (input: { readonly at: number; readonly sourceDigest: O.Option<Sha256PrefixedDigest> }) =>
  PublicationMetadata.make({ publisher, publishedAt: DateTime.makeUnsafe(input.at), sourceDigest: input.sourceDigest })

const metadataAt = (at: number) => metadataWith({ at, sourceDigest: O.none() })

const instanceSegment = Str.replace("sha256:", "sha256-")

// The decode results type their datasets by their fields, so the readers take any value holding quads.
type Quads = Pick<Rdf.Dataset, "quads">

const listOf = (dataset: Quads): ReadonlyArray<Rdf.Quad> => A.fromIterable(dataset.quads)

const quadsOf = (dataset: Quads): ReadonlyArray<string> => A.sort(A.map(listOf(dataset), Rdf.serializeQuad), Str.Order)

const datasetOf = (quads: Iterable<Rdf.Quad>) => Rdf.makeDataset(quads)

const withQuads = (edit: { readonly dataset: Rdf.Dataset; readonly extra: Iterable<Rdf.Quad> }) =>
  datasetOf(A.appendAll(listOf(edit.dataset), A.fromIterable(edit.extra)))

const without = (edit: { readonly dataset: Rdf.Dataset; readonly predicate: string }) =>
  datasetOf(A.filter(listOf(edit.dataset), (q) => q.predicate.value !== edit.predicate))

const mapQuads = (edit: { readonly dataset: Rdf.Dataset; readonly f: (quad: Rdf.Quad) => Rdf.Quad }) =>
  datasetOf(A.map(listOf(edit.dataset), edit.f))

const rename = (edit: { readonly dataset: Rdf.Dataset; readonly from: string; readonly to: string }) => {
  const swap = (value: string) => (value === edit.from ? edit.to : value)
  return mapQuads({
    dataset: edit.dataset,
    f: (q) =>
      Rdf.Quad.make({
        subject: Rdf.NamedNode.is(q.subject) ? node(swap(q.subject.value)) : q.subject,
        predicate: q.predicate,
        object: Rdf.NamedNode.is(q.object) ? node(swap(q.object.value)) : q.object,
        graph: Rdf.NamedNode.is(q.graph) ? node(swap(q.graph.value)) : q.graph
      })
  })
}

const renameAll = (edit: { readonly dataset: Rdf.Dataset; readonly pairs: ReadonlyArray<readonly [string, string]> }) =>
  A.reduce(edit.pairs, edit.dataset, (current, [from, to]) => rename({ dataset: current, from, to }))

const replaceWhere = (edit: {
  readonly dataset: Rdf.Dataset
  readonly predicate: string
  readonly replace: (quad: Rdf.Quad) => Rdf.Quad
}) => mapQuads({ dataset: edit.dataset, f: (q) => (q.predicate.value === edit.predicate ? edit.replace(q) : q) })

const withSubject = (subject: Rdf.Subject) => (q: Rdf.Quad) => Rdf.Quad.make(Struct.assign(q, { subject }))

const withObject = (object: Rdf.ObjectTerm) => (q: Rdf.Quad) => Rdf.Quad.make(Struct.assign(q, { object }))

const withGraph = (graph: Rdf.GraphTerm) => (q: Rdf.Quad) => Rdf.Quad.make(Struct.assign(q, { graph }))

const quadOf = (read: { readonly dataset: Rdf.Dataset; readonly predicate: string }): Rdf.Quad =>
  O.getOrThrow(A.findFirst(listOf(read.dataset), (q) => q.predicate.value === read.predicate))

const P = {
  type: iri("rdf:type"),
  hasAssertion: iri("np:hasAssertion"),
  hasProvenance: iri("np:hasProvenance"),
  hasPublicationInfo: iri("np:hasPublicationInfo"),
  coreJson: iri("epistemic:coreJson"),
  sourceDigest: iri("epistemic:sourceDigest"),
  wasGeneratedBy: iri("prov:wasGeneratedBy"),
  wasAttributedTo: iri("prov:wasAttributedTo"),
  publisherTerm: iri("dcterms:publisher"),
  created: iri("dcterms:created")
}

const json = iri("rdf:JSON")

const xsdString = iri("xsd:string")

const defaultGraph = Rdf.DefaultGraph.make({ termType: "DefaultGraph", value: "" })

const baseCore = () =>
  Core.make(Struct.assign(coreAt({ at: 10 }), { supportAtCreation: HashSet.make(occurrence("1"), occurrence("2")) }))

const publish = Effect.fnUntraced(function* (input: {
  readonly core: Core
  readonly metadata: PublicationMetadata
}): Effect.fn.Return<Published, Failure, Digest.Digest> {
  const claim = yield* arrows.mint(input.core)
  const record = Claims.ClaimRecord.make({ claim, core: input.core })
  const publication = codec.NanopubPublication.make({ record, metadata: input.metadata })
  const dataset = yield* codec.encode(publication)
  const id = yield* mintNanopubId(claim, input.metadata)
  return { publication, dataset, iris: nanopubIris(id), id }
})

const reasonOf = (result: { readonly _tag: string }): string =>
  NanopubRefused.is(result) ? result.reason : result._tag

const outcomes = Effect.fnUntraced(function* (
  input: Rdf.Dataset
): Effect.fn.Return<ReadonlyArray<string>, Failure, Digest.Digest> {
  const decoded = yield* codec.decode(input)
  const normalized = yield* codec.normalize(input)
  return [reasonOf(decoded), reasonOf(normalized)]
})

const accepted = Effect.fnUntraced(function* (input: Rdf.Dataset): Effect.fn.Return<Accepted, Failure, Digest.Digest> {
  const decoded = yield* codec.decode(input)
  assertTrue(codec.NanopubDecodeResult.guards.Accepted(decoded), `expected Accepted, got ${reasonOf(decoded)}`)
  return decoded
})

it.layer(Digest.layerWebCrypto, { timeout: "60 seconds" })("nanopublication adapter", (it) => {
  it.effect(
    "verifies both declared goldens and an independent SHA-256 over their canonical bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError | PreimageGoldenError, Digest.Digest> {
      yield* NanopubPreimage.verifyGolden()
      yield* NanopubAgentPreimage.verifyGolden()
      const crypto = yield* Digest.Digest
      const sha = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string> {
        const bytes = yield* crypto.digest(Digest.sha256, new TextEncoder().encode(text))
        return `sha256:${Hex.encode(bytes)}`
      })
      const publication = yield* sha(
        `["nanopub/v1","sha256:${Str.repeat(64)("a")}",{"publishedAt":1000,"publisher":"https://example.org/publisher"}]`
      )
      const agent = yield* sha('["nanopub-agent/v1",{"_tag":"Person","principal":"fixture"}]')
      expect([publication, agent]).toStrictEqual([NanopubPreimage.golden.hash, NanopubAgentPreimage.golden.hash])
    })
  )

  it.effect(
    "writes one head, assertion, provenance and pubinfo graph under five distinct derived names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset, iris, id } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const names = [iris.publication, iris.head, iris.assertion, iris.provenance, iris.pubinfo]
      expect(HashSet.size(HashSet.fromIterable(names))).toBe(5)
      expect(iris.publication).toBe(mint("instance", [instanceSegment(id)]))
      expect(A.dedupe(A.map(listOf(dataset), (q) => q.graph.value)).length).toBe(4)
      expect(HashSet.size(dataset.quads)).toBe(9)
      const core = quadOf({ dataset, predicate: P.coreJson })
      expect(core.graph.value).toBe(iris.assertion)
      expect(Rdf.Literal.is(core.object) && Rdf.Literal.datatypeOf(core.object).value).toBe(json)
      const provenance = quadOf({ dataset, predicate: P.wasGeneratedBy })
      expect([provenance.subject.value, provenance.graph.value]).toStrictEqual([iris.assertion, iris.provenance])
      expect(quadOf({ dataset, predicate: P.wasAttributedTo }).subject.value).toBe(iris.assertion)
      expect(quadOf({ dataset, predicate: P.publisherTerm }).subject.value).toBe(iris.publication)
      expect(HashSet.some(dataset.quads, (q) => q.predicate.value === P.sourceDigest)).toBe(false)
    })
  )

  it.effect(
    "decode(encode(record)) is the record and encode(decode(s).accepted) is normalize(s)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const digest = Sha256PrefixedDigest.make(`sha256:${Str.repeat(64)("c")}`)
      const cases = [
        baseCore(),
        Core.make(
          Struct.assign(baseCore(), {
            valid: ValidTime.cases.Interval.make({
              validFrom: DateTime.makeUnsafe(5),
              validTo: O.some(DateTime.makeUnsafe(50))
            })
          })
        ),
        Core.make(
          Struct.assign(baseCore(), {
            valid: ValidTime.cases.Interval.make({ validFrom: DateTime.makeUnsafe(5), validTo: O.none() })
          })
        )
      ]
      for (const core of cases) {
        for (const metadata of [metadataAt(1000), metadataWith({ at: 2000, sourceDigest: O.some(digest) })]) {
          const { publication, dataset } = yield* publish({ core, metadata })
          const decoded = yield* accepted(dataset)
          expect(isDecodeResult(decoded)).toBe(true)
          expect(samePublication(decoded.accepted, publication)).toBe(true)
          expect(HashSet.size(decoded.residual.quads)).toBe(0)
          const reencoded = yield* codec.encode(codec.NanopubPublication.make(decoded.accepted))
          const normalized = yield* codec.normalize(dataset)
          assertTrue(NanopubNormalizeResult.guards.Normalized(normalized))
          assertSome(normalizedOf(normalized).pipe(O.map((result) => quadsOf(result.dataset))), quadsOf(reencoded))
          expect(quadsOf(reencoded)).toStrictEqual(quadsOf(dataset))
        }
      }
    })
  )

  it.effect.prop(
    "generated publications round-trip and normalize to their own encoding",
    [
      S.Int.check(S.isBetween({ minimum: 1, maximum: 1_000_000 })),
      S.Int.check(S.isBetween({ minimum: 0, maximum: 4_102_444_800_000 })),
      S.Boolean
    ],
    Effect.fnUntraced(function* ([subject, at, withDigest]): Effect.fn.Return<void, Failure, Digest.Digest> {
      const core = coreAt({ at: 10, subject })
      const digest = withDigest ? O.some(generatedDigest) : O.none()
      const { publication, dataset } = yield* publish({ core, metadata: metadataWith({ at, sourceDigest: digest }) })
      const decoded = yield* accepted(datasetOf(A.reverse(listOf(dataset))))
      expect(samePublication(decoded.accepted, publication)).toBe(true)
      const normalized = yield* codec.normalize(withQuads({ dataset, extra: dataset.quads }))
      assertSome(normalizedOf(normalized).pipe(O.map((result) => quadsOf(result.dataset))), quadsOf(dataset))
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "reordered and repeated identical quads decode and normalize to one quad set",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { publication, dataset } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const reordered = datasetOf(A.reverse(listOf(dataset)))
      const repeated = withQuads({ dataset, extra: dataset.quads })
      for (const input of [reordered, repeated]) {
        const decoded = yield* accepted(input)
        expect(samePublication(decoded.accepted, publication)).toBe(true)
        expect(HashSet.size(decoded.residual.quads)).toBe(0)
        const normalized = yield* codec.normalize(input)
        assertSome(normalizedOf(normalized).pipe(O.map((result) => quadsOf(result.dataset))), quadsOf(dataset))
      }
    })
  )

  it.effect(
    "two support orders encode to one dataset",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const forward = Core.make(
        Struct.assign(coreAt({ at: 10 }), { supportAtCreation: HashSet.make(occurrence("1"), occurrence("2")) })
      )
      const backward = Core.make(
        Struct.assign(coreAt({ at: 10 }), { supportAtCreation: HashSet.make(occurrence("2"), occurrence("1")) })
      )
      const left = yield* publish({ core: forward, metadata: metadataAt(1000) })
      const right = yield* publish({ core: backward, metadata: metadataAt(1000) })
      expect(quadsOf(left.dataset)).toStrictEqual(quadsOf(right.dataset))
    })
  )

  it.effect(
    "round-trips a typed caller proposition through its own codec",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const Typed = makeClaimCore({
        identity: $T,
        proposition: S.Struct({
          observedAt: S.DateTimeUtcFromMillis,
          note: S.OptionFromOptionalKey(S.NonEmptyString)
        }),
        ids: {
          logicalKey: (p) => `observed:${DateTime.toEpochMillis(p.observedAt)}`,
          scope: S.NonEmptyString,
          principal: S.NonEmptyString,
          action: S.NonEmptyString,
          revision: S.NonEmptyString
        }
      })
      const typed = makeNanopubCodec({ binding: Typed })
      const typedArrows = makeClaimArrows(Typed)
      const samePublished = S.toEquivalence(typed.NanopubPublication)
      for (const note of [O.none<string>(), O.some("noted")]) {
        const core = Typed.ClaimCore.make({
          proposition: { observedAt: DateTime.makeUnsafe(7), note },
          logicalKey: "observed:7",
          supportAtCreation: HashSet.empty(),
          derivedFrom: HashSet.empty(),
          supersedes: O.none(),
          generatedBy: activity,
          assertedBy: Typed.AgentRef.cases.Organization.make({ organization: "office" }),
          valid: ValidTime.cases.Unknown.make({}),
          knowledgeStart: DateTime.makeUnsafe(10),
          scope: "fixture"
        })
        const claim = yield* typedArrows.mint(core)
        const publication = typed.NanopubPublication.make({
          record: Typed.ClaimRecord.make({ claim, core }),
          metadata: metadataAt(1000)
        })
        const dataset = yield* typed.encode(publication)
        const literal = quadOf({ dataset, predicate: P.coreJson }).object
        expect(Rdf.Literal.is(literal) && Str.includes('"observedAt":7')(literal.value)).toBe(true)
        const decoded = yield* typed.decode(dataset)
        assertTrue(typed.NanopubDecodeResult.guards.Accepted(decoded) && samePublished(decoded.accepted, publication))
      }
    })
  )

  it.effect(
    "keeps foreign predicates and token-looking triples residual, never in the record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { publication, dataset, iris } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const claim = quadOf({ dataset, predicate: P.coreJson }).subject
      const token = node("https://example.org/ns/humanAdmissionToken")
      const extra = [
        Rdf.Quad.make({
          subject: node(iris.publication),
          predicate: node(iri("rdfs:label")),
          object: Rdf.Literal.typed("label", xsdString),
          graph: node(iris.pubinfo)
        }),
        Rdf.Quad.make({
          subject: claim,
          predicate: token,
          object: Rdf.Literal.typed(`sha256:${Str.repeat(64)("e")}`, xsdString),
          graph: node(iris.assertion)
        }),
        Rdf.Quad.make({
          subject: node(iris.assertion),
          predicate: node("https://example.org/ns/admittedBy"),
          object: node("https://example.org/person/1"),
          graph: node(iris.provenance)
        }),
        Rdf.Quad.make({
          subject: node(iris.assertion),
          predicate: node(P.type),
          object: node("https://example.org/ns/Assertion"),
          graph: node(iris.head)
        }),
        Rdf.makeQuad(node("https://example.org/other"), token, node("https://example.org/value"))
      ]
      const input = withQuads({ dataset, extra })
      const decoded = yield* accepted(input)
      expect(samePublication(decoded.accepted, publication)).toBe(true)
      expect(quadsOf(decoded.residual)).toStrictEqual(quadsOf(datasetOf(extra)))
      const normalized = yield* codec.normalize(input)
      assertSome(normalizedOf(normalized).pipe(O.map((result) => quadsOf(result.dataset))), quadsOf(dataset))
      assertSome(normalizedOf(normalized).pipe(O.map((result) => quadsOf(result.residual))), quadsOf(datasetOf(extra)))
    })
  )

  it.effect(
    "rejects foreign publication names as import metadata with the original input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset, iris } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const input = renameAll({
        dataset,
        pairs: [
          [iris.publication, "https://example.org/np/1"],
          [iris.head, "https://example.org/np/1/head"],
          [iris.assertion, "https://example.org/np/1/assertion"],
          [iris.provenance, "https://example.org/np/1/provenance"],
          [iris.pubinfo, "https://example.org/np/1/pubinfo"]
        ]
      })
      const decoded = yield* codec.decode(input)
      expect(NanopubForeign.is(decoded) && decoded.publication).toBe("https://example.org/np/1")
      expect(NanopubForeign.is(decoded) && quadsOf(decoded.input)).toStrictEqual(quadsOf(input))
      const got = yield* outcomes(input)
      expect(got).toStrictEqual(["Foreign", "Foreign"])
    })
  )

  it.effect(
    "refuses a foreign-named dataset that fails a profile check, in decode and normalize",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset, iris } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const foreign = renameAll({
        dataset,
        pairs: [
          [iris.publication, "https://example.org/np/1"],
          [iris.head, "https://example.org/np/1/head"],
          [iris.assertion, "https://example.org/np/1/assertion"],
          [iris.provenance, "https://example.org/np/1/provenance"],
          [iris.pubinfo, "https://example.org/np/1/pubinfo"]
        ]
      })
      const headOnly = datasetOf(A.filter(listOf(foreign), (q) => q.graph.value === "https://example.org/np/1/head"))
      const cases = [
        [headOnly, "InvalidCore"],
        [without({ dataset: foreign, predicate: P.wasAttributedTo }), "ProvenanceMismatch"],
        [without({ dataset: foreign, predicate: P.created }), "InvalidPublicationMetadata"]
      ] as const
      for (const [input, reason] of cases) {
        const got = yield* outcomes(input)
        expect([reason, got]).toStrictEqual([reason, [reason, reason]])
        const decoded = yield* codec.decode(input)
        expect(NanopubRefused.is(decoded) && quadsOf(decoded.input)).toStrictEqual(quadsOf(input))
      }
    })
  )

  it.effect("requires an owner core that encodes to an object carrying assertedBy", () =>
    Effect.sync(() => {
      const stringCore = Struct.assign(Claims, { ClaimCore: S.fromJsonString(Claims.ClaimCore) })
      expectTypeOf<typeof stringCore.ClaimCore>().not.toExtend<
        Parameters<typeof makeNanopubCodec>[0]["binding"]["ClaimCore"]
      >()
      expectTypeOf<typeof Claims.ClaimCore>().toExtend<Parameters<typeof makeNanopubCodec>[0]["binding"]["ClaimCore"]>()
    })
  )

  it.effect(
    "refuses a stale publication id after publisher and time edits, in decode and normalize",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const publisherEdit = replaceWhere({
        dataset,
        predicate: P.publisherTerm,
        replace: withObject(node("https://example.org/other-publisher"))
      })
      const timeEdit = replaceWhere({
        dataset,
        predicate: P.created,
        replace: withObject(Rdf.Literal.typed(DateTime.formatIso(DateTime.makeUnsafe(2000)), iri("xsd:dateTime")))
      })
      for (const input of [publisherEdit, timeEdit]) {
        const got = yield* outcomes(input)
        expect(got).toStrictEqual(["StalePublicationId", "StalePublicationId"])
        const decoded = yield* codec.decode(input)
        expect(NanopubRefused.is(decoded) && quadsOf(decoded.input)).toStrictEqual(quadsOf(input))
      }
    })
  )

  it.effect(
    "refuses one wrong derived graph IRI in decode and normalize",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset, iris, id } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const wrong = mint("instance", [instanceSegment(id), "information"])
      const input = rename({ dataset, from: iris.pubinfo, to: wrong })
      const got = yield* outcomes(input)
      expect(got).toStrictEqual(["WrongDerivedIri", "WrongDerivedIri"])
    })
  )

  it.effect(
    "refuses a wrong core hash, mismatched provenance, graph collision and a missing head edge",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset, iris } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const literal = quadOf({ dataset, predicate: P.coreJson }).object
      const coreText = Rdf.Literal.is(literal) ? literal.value : ""
      const wrongCore = replaceWhere({
        dataset,
        predicate: P.coreJson,
        replace: withObject(
          Rdf.Literal.typed(Str.replace('"text":"subject 1"', '"text":"subject 1 edited"')(coreText), json)
        )
      })
      const agent = replaceWhere({
        dataset,
        predicate: P.wasAttributedTo,
        replace: withObject(node("https://example.org/agent/2"))
      })
      const generation = replaceWhere({
        dataset,
        predicate: P.wasGeneratedBy,
        replace: withObject(node("https://example.org/activity/2"))
      })
      const collision = rename({ dataset, from: iris.provenance, to: iris.assertion })
      const missing = without({ dataset, predicate: P.hasProvenance })
      const cases = [
        [wrongCore, "CoreHashMismatch"],
        [agent, "ProvenanceMismatch"],
        [generation, "ProvenanceMismatch"],
        [without({ dataset, predicate: P.wasAttributedTo }), "ProvenanceMismatch"],
        [collision, "GraphCollision"],
        [missing, "MissingHeadEdge"]
      ] as const
      for (const [input, reason] of cases) {
        const got = yield* outcomes(input)
        expect([reason, got]).toStrictEqual([reason, [reason, reason]])
      }
    })
  )

  it.effect(
    "refuses datasets outside the profile's head structure with the original input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset, iris } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const other = yield* publish({ core: coreAt({ at: 10, subject: 2 }), metadata: metadataAt(1000) })
      const typeQuad = quadOf({ dataset, predicate: P.type })
      const assertionEdge = quadOf({ dataset, predicate: P.hasAssertion })
      const cases = [
        [datasetOf([]), "PublicationCount"],
        [withQuads({ dataset, extra: other.dataset.quads }), "PublicationCount"],
        [
          replaceWhere({ dataset, predicate: P.type, replace: withSubject(Rdf.makeBlankNode("publication")) }),
          "BlankPublication"
        ],
        [replaceWhere({ dataset, predicate: P.type, replace: withGraph(defaultGraph) }), "DefaultGraph"],
        [
          withQuads({ dataset, extra: [Rdf.Quad.make(Struct.assign(typeQuad, { graph: node(iris.assertion) }))] }),
          "GraphMixing"
        ],
        [
          mapQuads({
            dataset,
            f: (q) => (q.graph.value === iris.head ? Rdf.Quad.make(Struct.assign(q, { graph: defaultGraph })) : q)
          }),
          "DefaultGraph"
        ],
        [
          withQuads({
            dataset,
            extra: [Rdf.makeQuad(node(iris.publication), node(P.type), Rdf.Literal.typed("x", xsdString))]
          }),
          "Accepted"
        ],
        [
          withQuads({
            dataset,
            extra: [Rdf.Quad.make(Struct.assign(assertionEdge, { object: node("https://example.org/other") }))]
          }),
          "HeadCardinality"
        ],
        [
          replaceWhere({ dataset, predicate: P.hasAssertion, replace: withObject(Rdf.makeBlankNode("assertion")) }),
          "BlankGraphName"
        ],
        [
          replaceWhere({
            dataset,
            predicate: P.hasAssertion,
            replace: withObject(Rdf.Literal.typed("assertion", xsdString))
          }),
          "MissingHeadEdge"
        ],
        [
          replaceWhere({ dataset, predicate: P.wasGeneratedBy, replace: withGraph(Rdf.makeBlankNode("graph")) }),
          "BlankGraphName"
        ],
        [replaceWhere({ dataset, predicate: P.coreJson, replace: withGraph(node(iris.provenance)) }), "GraphMixing"],
        [
          withQuads({
            dataset,
            extra: [
              Rdf.Quad.make({
                subject: node("https://example.org/other"),
                predicate: node(P.hasAssertion),
                object: node(iris.assertion),
                graph: node(iris.head)
              })
            ]
          }),
          "HeadCardinality"
        ]
      ] as const
      for (const [input, reason] of cases) {
        const got = yield* outcomes(input)
        expect([reason, got]).toStrictEqual([reason, [reason, reason === "Accepted" ? "Normalized" : reason]])
      }
    })
  )

  it.effect(
    "refuses an unsupported core and malformed publication metadata, never a partial record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const { dataset } = yield* publish({ core: baseCore(), metadata: metadataAt(1000) })
      const coreQuad = quadOf({ dataset, predicate: P.coreJson })
      const publisherQuad = quadOf({ dataset, predicate: P.publisherTerm })
      const literal = coreQuad.object
      const coreText = Rdf.Literal.is(literal) ? literal.value : ""
      const cases = [
        [without({ dataset, predicate: P.coreJson }), "InvalidCore"],
        [
          withQuads({
            dataset,
            extra: [Rdf.Quad.make(Struct.assign(coreQuad, { subject: node("https://example.org/claim/2") }))]
          }),
          "InvalidCore"
        ],
        [
          replaceWhere({ dataset, predicate: P.coreJson, replace: withSubject(Rdf.makeBlankNode("claim")) }),
          "InvalidCore"
        ],
        [
          replaceWhere({ dataset, predicate: P.coreJson, replace: withObject(node("https://example.org/core")) }),
          "InvalidCore"
        ],
        [
          replaceWhere({ dataset, predicate: P.coreJson, replace: withObject(Rdf.Literal.typed("{", json)) }),
          "InvalidCore"
        ],
        [
          replaceWhere({
            dataset,
            predicate: P.coreJson,
            replace: withObject(Rdf.Literal.typed(`${coreText} `, json))
          }),
          "InvalidCore"
        ],
        [
          replaceWhere({ dataset, predicate: P.coreJson, replace: withObject(Rdf.Literal.typed(coreText, xsdString)) }),
          "InvalidCore"
        ],
        [
          replaceWhere({ dataset, predicate: P.coreJson, replace: withSubject(node("https://example.org/claim/1")) }),
          "CoreHashMismatch"
        ],
        [without({ dataset, predicate: P.publisherTerm }), "InvalidPublicationMetadata"],
        [
          replaceWhere({
            dataset,
            predicate: P.publisherTerm,
            replace: withObject(Rdf.Literal.typed("publisher", xsdString))
          }),
          "InvalidPublicationMetadata"
        ],
        [
          replaceWhere({ dataset, predicate: P.created, replace: withObject(node("https://example.org/time")) }),
          "InvalidPublicationMetadata"
        ],
        [
          replaceWhere({
            dataset,
            predicate: P.created,
            replace: withObject(Rdf.Literal.typed("not a time", iri("xsd:dateTime")))
          }),
          "InvalidPublicationMetadata"
        ],
        [
          replaceWhere({
            dataset,
            predicate: P.created,
            replace: withObject(Rdf.Literal.typed("1970-01-01T00:00:01Z", iri("xsd:dateTime")))
          }),
          "InvalidPublicationMetadata"
        ],
        [
          withQuads({
            dataset,
            extra: [
              Rdf.Quad.make(
                Struct.assign(publisherQuad, {
                  predicate: node(P.sourceDigest),
                  object: Rdf.Literal.typed("sha256:not-a-digest", xsdString)
                })
              )
            ]
          }),
          "InvalidPublicationMetadata"
        ]
      ] as const
      for (const [input, reason] of cases) {
        const got = yield* outcomes(input)
        expect([reason, got]).toStrictEqual([reason, [reason, reason]])
      }
      const digest = Sha256PrefixedDigest.make(`sha256:${Str.repeat(64)("f")}`)
      const twoDigests = yield* publish({
        core: baseCore(),
        metadata: metadataWith({ at: 1000, sourceDigest: O.some(digest) })
      })
      const digestQuad = quadOf({ dataset: twoDigests.dataset, predicate: P.sourceDigest })
      const doubled = withQuads({
        dataset: twoDigests.dataset,
        extra: [
          Rdf.Quad.make(
            Struct.assign(digestQuad, { object: Rdf.Literal.typed(`sha256:${Str.repeat(64)("0")}`, xsdString) })
          )
        ]
      })
      const doubledOutcome = yield* outcomes(doubled)
      expect(doubledOutcome).toStrictEqual(["InvalidPublicationMetadata", "InvalidPublicationMetadata"])
      const dropped = yield* outcomes(without({ dataset: twoDigests.dataset, predicate: P.sourceDigest }))
      expect(dropped).toStrictEqual(["StalePublicationId", "StalePublicationId"])
      const otherDigest = Sha256PrefixedDigest.make(`sha256:${Str.repeat(64)("0")}`)
      const swapped = replaceWhere({
        dataset: twoDigests.dataset,
        predicate: P.sourceDigest,
        replace: withObject(Rdf.Literal.typed(otherDigest, xsdString))
      })
      const swappedOutcome = yield* outcomes(swapped)
      expect(swappedOutcome).toStrictEqual(["StalePublicationId", "StalePublicationId"])
      const republished = yield* publish({
        core: baseCore(),
        metadata: metadataWith({ at: 1000, sourceDigest: O.some(otherDigest) })
      })
      expect(republished.id).not.toBe(twoDigests.id)
      const reread = yield* accepted(republished.dataset)
      expect(reread.publication).toBe(republished.id)
      assertSome(reread.accepted.metadata.sourceDigest, otherDigest)
    })
  )

  it.effect(
    "refuses to encode a record whose key does not re-mint from its core",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Digest.Digest> {
      const record = Claims.ClaimRecord.make({
        claim: ClaimId.make(`sha256:${Str.repeat(64)("b")}`),
        core: baseCore()
      })
      const refusal = yield* codec.encode(codec.NanopubPublication.make({ record, metadata: metadataAt(1000) })).pipe(
        Effect.as(O.none<string>()),
        Effect.catchTag("ClaimCoreInvalid", (error) => Effect.succeed(O.some(error.reason)))
      )
      assertSome(refusal, "KeyMismatch")
    })
  )
})
