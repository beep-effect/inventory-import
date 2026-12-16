import { assert, describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Model from "effect/ai/Model"
import * as Response from "effect/ai/Response"
import * as Digest from "effect/crypto/Digest"

import { DocumentKeyMismatch, DocumentKeyRepeated } from "@beep/annotation/AnnotationDocument"
import { AnnotationId } from "@beep/annotation/AnnotationId"
import { Generation, mintRunEntityId } from "@beep/annotation/Generation"
import { ExtractionDocument, ExtractionKinds } from "@beep/annotation/Kinds"
import { ActivityPin, mintActivityId } from "@beep/jsonc/ActivityStart"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { alignCandidates } from "@beep/langextract/Alignment/AlignmentBehavior"
import { AlignmentSource } from "@beep/langextract/Alignment/AlignmentModel"
import {
  ExtractionCandidate,
  GroundedExtraction,
  LangExtractRequest
} from "@beep/langextract/Extraction/ExtractionModel"
import { handoff, startExtraction } from "@beep/langextract/Handoff/HandoffBehavior"
import { decodeExtractionHandoff, encodeExtractionHandoff } from "@beep/langextract/Handoff/HandoffCodec"
import { ExtractionHandoff, HandoffRefused, extractionDocumentCodec } from "@beep/langextract/Handoff/HandoffModel"
import { layer } from "@beep/langextract/Service/ServiceLayer"
import { allowRemoteExtractionPolicyLayer } from "@beep/langextract/Service/ServicePolicy"
import { LangExtractService } from "@beep/langextract/Service/ServiceService"
import { ExtractionTarget, TargetAnnotation } from "@beep/langextract/Target/TargetModel"
import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { UnknownValue } from "@beep/schema/Wire"
import { mintCaptureId } from "@beep/text/Capture"
import { mintOccurrenceId } from "@beep/text/Occurrence"
import { TextAnchor } from "@beep/text/TextAnchor"
import type { VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"
import { VerifySourceTextIdentityInput, verifySourceTextIdentity } from "@beep/text/VerifiedTextAnchor"

import { sourceForText } from "./support/handoff.ts"

const personClass = TermIri.make(iri("semantica:person"))
const person = ExtractionTarget.make({
  name: "person",
  kind: "Entity",
  annotates: TargetAnnotation.cases.Mention.make({ class: personClass, coreference: O.some("cluster") })
})
const relation = ExtractionTarget.make({
  name: "relation",
  kind: "Relation",
  annotates: TargetAnnotation.cases.Relation.make({
    subject: "subject",
    object: "object",
    predicate: "predicate",
    predicates: { knows: TermIri.make(iri("semantica:shows")), observes: TermIri.make(iri("semantica:selected")) },
    endpoint: TermIri.make(iri("semantica:relation-endpoint"))
  })
})
const targets = [person, relation] as const
const text = "Ada knows Bob. Ada greets Charles."
const source = sourceForText(text)
const candidate = ({
  attributes,
  label,
  text: value
}: {
  readonly label: string
  readonly text: string
  readonly attributes: R.ReadonlyRecord<string, string>
}): ExtractionCandidate =>
  ExtractionCandidate.make({
    label,
    text: value,
    attributes: O.some(attributes),
    confidence: UnitInterval.makeOption(0.9)
  })
const candidates = [
  candidate({ label: "person", text: "Bob", attributes: { cluster: "people" } }),
  candidate({ label: "person", text: "Charles", attributes: { cluster: "people" } }),
  candidate({ label: "person", text: "BOB", attributes: { cluster: "people" } }),
  candidate({
    label: "relation",
    text: "Ada knows Bob.",
    attributes: { subject: "Ada", object: "Bob", predicate: "knows" }
  }),
  candidate({
    label: "relation",
    text: "Ada knows Bob.",
    attributes: { subject: "Ada", object: "Bob", predicate: "observes" }
  }),
  candidate({ label: "unknown", text: "Bob", attributes: {} }),
  candidate({ label: "person", text: "Nobody", attributes: {} }),
  candidate({ label: "relation", text: "Ada knows Bob.", attributes: { subject: "Ada" } }),
  candidate({
    label: "relation",
    text: "Ada knows Bob.",
    attributes: { subject: "Ada", object: "Bob", predicate: "unknown" }
  }),
  candidate({
    label: "relation",
    text: "Ada knows Bob.",
    attributes: { subject: "Ada", object: "B0b", predicate: "knows" }
  })
]
type HandoffServices = Digest.Digest | Model.ProviderName | Model.ModelName
type HandoffTestError =
  | S.SchemaError
  | HandoffRefused
  | DocumentKeyRepeated
  | DocumentKeyMismatch
  | PreimageMintError
  | VerifiedTextAnchorError
const testLayer = Layer.mergeAll(
  Digest.layerWebCrypto,
  Layer.succeed(Model.ProviderName, "test-provider"),
  Layer.succeed(Model.ModelName, "stub-model")
)
interface BuildOptions {
  readonly grounded: ReadonlyArray<GroundedExtraction>
  readonly sourceText: string
  readonly overCap: ReadonlyArray<ExtractionCandidate>
}
const fullBuild: BuildOptions = {
  grounded: alignCandidates(
    candidates,
    AlignmentSource.make({ sourceText: text, fuzzyThreshold: UnitInterval.make(1) })
  ),
  sourceText: text,
  overCap: []
}
const build = Effect.fn("HandoffTest.build")(function* ({
  grounded,
  overCap,
  sourceText
}: BuildOptions): Effect.fn.Return<ExtractionHandoff, HandoffTestError, HandoffServices> {
  const capture = sourceForText(sourceText)
  const verified = yield* verifySourceTextIdentity(
    VerifySourceTextIdentityInput.make({ expectedSource: capture, source: capture, sourceText })
  )
  const activity = yield* startExtraction({ prompt: "synthetic prompt", source: capture, started: 0 })
  return yield* handoff({ targets, verified, candidates: grounded, overCap, activity, at: DateTime.makeUnsafe(1) })
})
const decodeGeneration = S.decodeUnknownEffect(Generation)
const decodeHandoffType = S.decodeUnknownEffect(S.toType(ExtractionHandoff))
const canonicalize = UnknownValue.FromJson.encodeUnknownEffect

interface ModelCallsShape extends Ref.Ref<number> {}
class ModelCalls extends Context.Service<ModelCalls, ModelCallsShape>()(
  "@beep/langextract/test/Handoff.test/ModelCalls"
) {}
const mismatchModel = Model.make(
  "test-provider",
  "stub-model",
  Layer.effect(
    LanguageModel.LanguageModel,
    Effect.gen(function* () {
      const calls = yield* ModelCalls
      const usage = Response.Usage.make({
        inputTokens: { cacheRead: undefined, cacheWrite: undefined, total: 0, uncached: 0 },
        outputTokens: { reasoning: undefined, text: 0, total: 0 }
      })
      return yield* LanguageModel.make({
        generateText: () =>
          calls.pipe(
            Ref.update(Num.increment),
            Effect.as([
              Response.makePart("text", { text: '{"extractions":[]}' }),
              Response.makePart("finish", { reason: "stop", response: undefined, usage })
            ])
          ),
        streamText: () => Stream.empty
      })
    })
  )
).pipe(Layer.provideMerge(Layer.effect(ModelCalls, Ref.make(0))))
const mismatchLayer = layer.pipe(
  Layer.provideMerge(Layer.mergeAll(mismatchModel, allowRemoteExtractionPolicyLayer, testLayer))
)

describe("verified handoff", () => {
  it.layer(testLayer, { timeout: "10 seconds" })("document and readings", (it) => {
    it.effect(
      "P3-H the handoff names the capture with both digests, its scope and its pins",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        expect(h.document.text).toEqual(source)
      })
    )
    it.effect(
      "P3-H every target is a verified receipt of the aligner's anchor",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        for (const [id, row] of h.document.anchors) {
          const yielded1 = yield* mintOccurrenceId(row)
          expect(yielded1).toBe(id)
          expect(row.receipt.source).toEqual(source)
          expect(Str.slice(row.receipt.anchor.startChar, row.receipt.anchor.endChar)(text)).toBe(
            row.receipt.anchor.quote
          )
        }
      })
    )
    it.effect(
      "P3-H the producer is an activity minted at start",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        expect(h.activity.start.operation).toBe(iri("operation:Extract"))
        expect(h.activity.start.pin).toEqual(
          ActivityPin.cases.Engine.make({ engine: "test-provider", edition: "stub-model" })
        )
        const yielded2 = yield* mintCaptureId(source)
        expect(h.activity.start.used).toEqual(HashSet.make(yielded2))
        const yielded3 = yield* mintActivityId(h.activity.start)
        expect(h.activity.id).toBe(yielded3)
        const expectedPromptDigest = Sha256PrefixedDigest.make(
          `sha256:${process.getBuiltinModule("node:crypto").createHash("sha256").update("synthetic prompt").digest("hex")}`
        )
        assertSome(h.activity.start.promptDigest, expectedPromptDigest)
        for (const generations of HashMap.values(h.document.attribution))
          for (const generation of generations) {
            expect(generation.activity).toBe(h.activity.id)
            expect(O.getOrThrow(generation.at).epochMilliseconds).toBeGreaterThanOrEqual(
              h.activity.start.started.epochMilliseconds
            )
          }
      })
    )
    it.effect(
      "P3-H readings keep the label, model text, attributes, tier and confidence",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const anchor = TextAnchor.make({ startChar: S.Natural.make(10), endChar: S.Natural.make(13), quote: "Bob" })
        const fields = {
          label: "person",
          text: "Bob",
          anchor,
          confidence: UnitInterval.makeOption(0.7),
          attributes: O.some({ cluster: "one" })
        }
        const h = yield* build({
          ...fullBuild,
          grounded: [
            GroundedExtraction.cases.MatchExact.make(fields),
            GroundedExtraction.cases.MatchLesser.make(fields),
            GroundedExtraction.cases.MatchMinimalFold.make(fields),
            GroundedExtraction.cases.MatchFuzzy.make(fields)
          ]
        })
        const readings = h.readings.pipe(HashMap.toValues, A.flatten)
        expect(A.map(readings, (reading) => reading.alignment)).toEqual([
          "MatchExact",
          "MatchLesser",
          "MatchMinimalFold",
          "MatchFuzzy"
        ])
        expect(readings).toEqual(
          A.map(["MatchExact", "MatchLesser", "MatchMinimalFold", "MatchFuzzy"], (alignment, candidate) => ({
            candidate,
            label: fields.label,
            text: fields.text,
            attributes: fields.attributes,
            confidence: fields.confidence,
            alignment
          }))
        )
        const aligned = alignCandidates(candidates, AlignmentSource.make({ sourceText: text }))
        const tail = [
          candidate({ label: "tail-person", text: "Bob", attributes: { source: "cap" } }),
          candidate({ label: "tail-relation", text: "Ada", attributes: {} })
        ]
        const complete = yield* build({ ...fullBuild, grounded: aligned, overCap: tail })
        const originals = A.appendAll(candidates, tail)
        const all = A.appendAll(complete.readings.pipe(HashMap.toValues, A.flatten), complete.residual)
        expect(all).toHaveLength(originals.length)
        for (const reading of all) {
          const original = A.getUnsafe(originals, reading.candidate)
          expect(reading.label).toBe(original.label)
          expect(reading.text).toBe(original.text)
          expect(reading.attributes).toEqual(original.attributes)
          expect(reading.confidence).toEqual(original.confidence)
          expect(reading.alignment).toBe(
            reading.candidate < aligned.length ? A.getUnsafe(aligned, reading.candidate).alignmentStatus : "Unaligned"
          )
        }
      })
    )
    it.effect(
      "P3-H relation and coreference candidates are typed annotations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        const relations = h.document.annotations.pipe(
          HashMap.toValues,
          A.filter(S.is(ExtractionKinds.RelationCandidate.case))
        )
        expect(relations).toHaveLength(2)
        expect(relations[0]?.body.subject).toBe(relations[1]?.body.subject)
        const rel = O.getOrThrow(A.head(relations))
        expect(HashSet.size(rel.targets)).toBe(1)
        const isMention = S.is(ExtractionKinds.Mention.case)
        expect(isMention(HashMap.getUnsafe(h.document.annotations, rel.body.subject))).toBe(true)
        expect(isMention(HashMap.getUnsafe(h.document.annotations, rel.body.object))).toBe(true)
        const coref = h.document.annotations.pipe(
          HashMap.toValues,
          A.findFirst(S.is(ExtractionKinds.CorefCandidate.case)),
          O.getOrThrow
        )
        const union = HashSet.fromIterable(
          A.flatMap(A.fromIterable(coref.body.members), (id) =>
            A.fromIterable(HashMap.getUnsafe(h.document.annotations, id).targets)
          )
        )
        expect(coref.targets).toEqual(union)
        expect(HashSet.size(coref.body.members)).toBe(2)
      })
    )
    it.effect(
      "P3-H no candidate is lost",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        expect(h.candidateCount).toBe(candidates.length)
        expect(A.map(h.residual, (candidate) => candidate.reason)).toEqual([
          "UnmappedLabel",
          "Unaligned",
          "RelationAttributeMissing",
          "UnmappedPredicate",
          "RelationEndpointUnresolved"
        ])
        const aligned = alignCandidates(
          candidates,
          AlignmentSource.make({ sourceText: text, fuzzyThreshold: UnitInterval.make(1) })
        )
        for (const candidate of h.residual) {
          const original = A.getUnsafe(aligned, candidate.candidate)
          if (original.alignmentStatus === "Unaligned") assertNone(candidate.anchor)
          else assertSome(candidate.anchor, original.anchor)
        }
        const shortened = Struct.assign(h, { residual: A.dropRight(h.residual, 1) })
        const yielded4 = yield* decodeHandoffType(shortened).pipe(Effect.isFailure)
        expect(yielded4).toBe(true)
        for (const index of [0, 99]) {
          const malformed = Struct.assign(h, {
            residual: A.map(h.residual, (candidate, position) =>
              position === 0 ? Struct.assign(candidate, { candidate: index }) : candidate
            )
          })
          const fails = yield* decodeHandoffType(malformed).pipe(Effect.isFailure)
          expect(fails).toBe(true)
        }
      })
    )
    it.effect(
      "P3-H no candidate is lost at the edges",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const single = GroundedExtraction.cases.MatchExact.make({
          label: "person",
          text: "Bob",
          anchor: TextAnchor.make({ startChar: S.Natural.make(10), endChar: S.Natural.make(13), quote: "Bob" })
        })
        const withoutCluster = yield* build({ ...fullBuild, grounded: [single] })
        expect(HashMap.size(withoutCluster.document.annotations)).toBe(1)
        const evidenceText = "😀 Bob"
        const evidence = TextAnchor.make({
          startChar: S.Natural.make(0),
          endChar: S.Natural.make(evidenceText.length),
          quote: evidenceText
        })
        for (const endpoints of [
          { subject: "\ud83d", object: "Bob" },
          { subject: "Bob", object: "\ud83d" },
          { subject: "", object: "Bob" }
        ]) {
          const badEndpoint = GroundedExtraction.cases.MatchExact.make({
            label: "relation",
            text: evidenceText,
            anchor: evidence,
            attributes: O.some({ ...endpoints, predicate: "knows" })
          })
          const unresolved = yield* build({ ...fullBuild, grounded: [badEndpoint], sourceText: evidenceText })
          expect(unresolved.residual[0]?.reason).toBe("RelationEndpointUnresolved")
        }
        const capped = yield* build({
          ...fullBuild,
          grounded: [],
          overCap: [candidate({ label: "person", text: "cap-skipped", attributes: { source: "cap" } })]
        })
        expect(capped.candidateCount).toBe(1)
        expect(capped.residual[0]?.reason).toBe("OverExtractionCap")
        const empty = yield* build({ ...fullBuild, grounded: [] })
        expect(empty.candidateCount).toBe(0)
        const refused = yield* build({
          ...fullBuild,
          grounded: [
            GroundedExtraction.cases.MatchExact.make({
              label: "person",
              text: "Ada",
              anchor: TextAnchor.make({ startChar: S.Natural.make(1), endChar: S.Natural.make(4), quote: "Ada" })
            })
          ]
        })
        expect(refused.residual[0]?.reason).toBe("VerificationRefused")
      })
    )
    it.effect(
      "P3-H the checked wire refuses forged and repeated document keys",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        const wire = yield* encodeExtractionHandoff(h)
        const forged = {
          ...wire,
          document: {
            ...wire.document,
            attribution: A.map(wire.document.attribution, ([key, generations]) => [
              key,
              A.map(generations, (generation) => ({
                ...generation,
                run: `sha256:${Str.repeat(64)("f")}`
              }))
            ])
          }
        }
        const refused = yield* decodeExtractionHandoff(forged).pipe(Effect.isFailure)
        expect(refused).toBe(true)
        const error = yield* decodeExtractionHandoff(forged).pipe(Effect.flip, Effect.orDie)
        expect(error).toBeInstanceOf(DocumentKeyMismatch)
        const repeated = {
          ...wire,
          document: {
            ...wire.document,
            anchors: A.append(wire.document.anchors, A.getUnsafe(wire.document.anchors, 0))
          }
        }
        const repeatedError = yield* decodeExtractionHandoff(repeated).pipe(Effect.flip, Effect.orDie)
        expect(repeatedError).toBeInstanceOf(DocumentKeyRepeated)
      })
    )
    it.effect(
      "P3-H the checked wire refuses a consistently forged annotation key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build({
          ...fullBuild,
          grounded: alignCandidates(
            [candidate({ label: "person", text: "Bob", attributes: {} })],
            AlignmentSource.make({ sourceText: text })
          )
        })
        const [originalId, annotation] = O.getOrThrow(h.document.annotations.pipe(HashMap.toEntries, A.head))
        const forgedId = AnnotationId.make(`sha256:${Str.repeat(64)("f")}`)
        const original = h.document.attribution.pipe(
          HashMap.getUnsafe(originalId),
          A.fromIterable,
          A.head,
          O.getOrThrow
        )
        const run = yield* mintRunEntityId(forgedId, h.activity.id)
        const document = ExtractionDocument.make(
          Struct.assign(h.document, {
            annotations: HashMap.make([forgedId, annotation]),
            attribution: HashMap.make([
              forgedId,
              HashSet.make(Generation.make(Struct.assign(original, { content: forgedId, run })))
            ])
          })
        )
        const forged = ExtractionHandoff.make(
          Struct.assign(h, {
            document,
            readings: HashMap.make([forgedId, HashMap.getUnsafe(h.readings, originalId)])
          })
        )
        const wire = yield* encodeExtractionHandoff(forged)
        const refused = yield* decodeExtractionHandoff(wire).pipe(Effect.isFailure)
        expect(refused).toBe(true)
        const error = yield* decodeExtractionHandoff(wire).pipe(Effect.flip, Effect.orDie)
        expect(error).toBeInstanceOf(DocumentKeyMismatch)
      })
    )
    it.effect(
      "P3-H the checked wire refuses readings that name no annotation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        const wire = yield* encodeExtractionHandoff(h)
        const unknown = `sha256:${Str.repeat(64)("f")}`
        const malformed = {
          ...wire,
          readings: A.map(wire.readings, ([key, readings], index) => [index === 0 ? unknown : key, readings])
        }
        const rejected = yield* decodeExtractionHandoff(malformed).pipe(Effect.isFailure)
        expect(rejected).toBe(true)
      })
    )
    it.effect(
      "P3-H the checked wire refuses a correctly minted generation of another activity in an otherwise valid document",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        const wire = yield* encodeExtractionHandoff(h)
        const other = yield* startExtraction({ prompt: "other generation", source, started: 0 })
        const attribution = yield* Effect.forEach(
          wire.document.attribution,
          ([key, generations]) =>
            Effect.forEach(
              generations,
              Effect.fnUntraced(function* (generation): Effect.fn.Return<
                typeof generation,
                S.SchemaError | PreimageMintError,
                Digest.Digest
              > {
                const original = yield* decodeGeneration(generation)
                const run = yield* mintRunEntityId(original.content, other.id)
                return { ...generation, activity: other.id, run }
              }),
              { concurrency: 1 }
            ).pipe(Effect.map((rows) => [key, rows] as const)),
          { concurrency: 1 }
        )
        const malformed = { ...wire, document: { ...wire.document, attribution } }
        yield* extractionDocumentCodec.decode(malformed.document)
        const rejected = yield* decodeExtractionHandoff(malformed).pipe(Effect.isFailure)
        expect(rejected).toBe(true)
      })
    )
    it.effect(
      "P3-H the checked wire refuses both residual anchor inconsistencies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        const wire = yield* encodeExtractionHandoff(h)
        for (const alignment of ["MatchExact", "Unaligned"]) {
          const malformed = {
            ...wire,
            residual: A.map(wire.residual, (residual, index) => {
              const { anchor, ...fields } = residual
              return index === 0 ? { ...fields, alignment, ...(alignment === "Unaligned" ? { anchor } : {}) } : residual
            })
          }
          const rejected = yield* decodeExtractionHandoff(malformed).pipe(Effect.isFailure)
          expect(rejected).toBe(true)
        }
      })
    )
    it.effect(
      "P3-H the handoff survives its checked codec",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, HandoffTestError, HandoffServices> {
        const h = yield* build(fullBuild)
        const encoded = yield* encodeExtractionHandoff(h)
        const yielded5 = yield* decodeExtractionHandoff(encoded)
        expect(yielded5).toEqual(h)
        const reversed = ExtractionHandoff.make(
          Struct.assign(h, {
            readings: h.readings.pipe(HashMap.map(A.reverse), HashMap.toEntries, A.reverse, HashMap.fromIterable)
          })
        )
        const yielded6 = yield* encodeExtractionHandoff(reversed)
        const yielded7 = yield* canonicalize(yielded6)
        const yielded8 = yield* canonicalize(encoded)
        expect(yielded7).toBe(yielded8)
        const otherActivity = yield* startExtraction({ prompt: "other prompt", source, started: 0 })
        const forged = ExtractionHandoff.make(
          Struct.assign(h, { activity: Struct.assign(h.activity, { start: otherActivity.start }) })
        )
        const forgedJson = yield* encodeExtractionHandoff(forged)
        const error = yield* decodeExtractionHandoff(forgedJson).pipe(Effect.flip, Effect.orDie)
        assert.instanceOf(error, HandoffRefused)
        expect(error.reason).toBe("ActivityIdMismatch")
        expect(A.map(encoded.readings, (entry) => entry[0])).toEqual(
          A.sort(
            A.map(encoded.readings, (entry) => entry[0]),
            Order.String
          )
        )
        const duplicate = { ...encoded, readings: A.append(encoded.readings, O.getOrThrow(A.head(encoded.readings))) }
        const repeated = yield* decodeExtractionHandoff(duplicate).pipe(Effect.flip, Effect.orDie)
        assert.instanceOf(repeated, HandoffRefused)
        expect(repeated.reason).toBe("ReadingsKeyRepeated")
        const yielded9 = yield* decodeExtractionHandoff({}).pipe(Effect.isFailure)
        expect(yielded9).toBe(true)
      })
    )
  })
  it.layer(mismatchLayer, { timeout: "10 seconds" })("capture input", (it) => {
    it.effect(
      "P3-H a text that is not the capture fails the run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, LangExtractService | ModelCalls> {
        const service = yield* LangExtractService
        const request = LangExtractRequest.make({ source, targets, text: "different text" })
        const error = yield* service.extract(request).pipe(Effect.flip, Effect.orDie)
        expect(error.reason).toBe("SourceTextMismatch")
        const calls = yield* ModelCalls
        const count = yield* Ref.get(calls)
        expect(count).toBe(0)
      })
    )
  })
})
