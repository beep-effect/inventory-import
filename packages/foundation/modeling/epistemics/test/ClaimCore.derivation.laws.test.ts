import { expect, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Graph from "effect/Graph"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as Hex from "effect/encoding/Hex"

import { makeDocumentCodec } from "@beep/annotation/AnnotationDocument"
import { AnnotationId } from "@beep/annotation/AnnotationId"
import { DocumentKinds, Sentence, TextDocument } from "@beep/annotation/Kinds"
import { ClaimCoreInvalid, ClaimPreimage } from "@beep/epistemics/ClaimCore"
import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
import type { ClaimLogEntry } from "@beep/epistemics/ClaimLogSchema"
import { AppendResult, ClaimLogViolation } from "@beep/epistemics/ClaimLogSchema"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { ActivityId } from "@beep/schema/ContentHash"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Anchored, mintOccurrenceId } from "@beep/text/Occurrence"
import {
  SourceTextDigest,
  SourceTextExtractor,
  SourceTextIdentity,
  SourceTextLocator
} from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"
import { VerifyTextAnchorInput, toTextAnchorVerificationReceipt, verifyTextAnchor } from "@beep/text/VerifiedTextAnchor"

import golden from "./fixtures/claim-core-v1.json" with { type: "json" }
import { Claims, Core, activity, arrows, coreAt, violationsOf } from "./support/Claims.ts"

type ClaimRecord = InstanceType<typeof Claims.ClaimRecord>

const id = (hex: string) => ClaimId.make(`sha256:${Str.repeat(64)(hex)}`)
const otherActivity = ActivityId.make(id("e"))
const sourceDigest = SourceTextDigest.make("sha256:1e7dc6d6c16565406afd121a89164b990879f5f47695e03b9c3fd0f07395a4ca")
const source = SourceTextIdentity.make({
  scopeRef: "fixture",
  sourceRef: "source",
  locator: SourceTextLocator.make("fixture.txt"),
  sourceDigest,
  textDigest: sourceDigest,
  extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
  normalizationVersion: "1"
})
const CoreJson = S.toCodecJson(Core).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const RecordJson = S.toCodecJson(Claims.ClaimRecord).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const codec = makeDocumentCodec({ schema: TextDocument, kinds: DocumentKinds })
const CoreInvalid = S.toType(ClaimCoreInvalid).pipe(withStatics((schema) => ({ is: S.is(schema) })))
const reason = <A, E>(result: Result.Result<A, E>) =>
  Result.match(result, {
    onSuccess: () => "success",
    onFailure: (failure) => (CoreInvalid.is(failure) ? failure.reason : "success")
  })
const outcome = <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.result, Effect.map(reason))
const generationAt = (millis: number) => ({ activity, at: DateTime.makeUnsafe(millis) })

interface Chain {
  readonly parents: HashSet.HashSet<ClaimId>
  readonly log: ReadonlyArray<ClaimLogEntry>
  readonly records: ReadonlyArray<ClaimRecord>
}

it.layer(Digest.layerWebCrypto, { timeout: "30 seconds" })("immutable claim identity", (it) => {
  it.effect(
    "L4-3 verifies the declared golden and an independent SHA-256 over canonical bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      yield* ClaimPreimage.verifyGolden()
      const crypto = yield* Digest.Digest
      const bytes = yield* crypto.digest(Digest.sha256, new TextEncoder().encode(golden.canonical))
      expect(`sha256:${Hex.encode(bytes)}`).toBe(golden.hash)
      expect(ClaimPreimage.golden.hash).toBe(golden.hash)
    })
  )

  it.effect(
    "L4-3 checked codecs normalize parent sets, preserve omitted keys and bind every creation field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const core = coreAt({ at: 10 })
      const claim = yield* arrows.mint(core)
      const record = Claims.ClaimRecord.make({ claim, core })
      const encoded = yield* arrows.encodeClaimRecord(record)
      expect(encoded).not.toHaveProperty("core.supersedes")
      const decoded = yield* arrows.decodeClaimRecord(encoded)
      expect(S.toEquivalence(Claims.ClaimRecord)(decoded, record)).toBe(true)
      const withParents = Core.make(Struct.assign(core, { derivedFrom: HashSet.make(id("b"), id("c")) }))
      const parentId = yield* arrows.mint(withParents)
      const wire = yield* S.encodeEffect(Core)(withParents)
      const repeated = yield* CoreJson.decodeEffect(Struct.assign(wire, { derivedFrom: [id("c"), id("b"), id("c")] }))
      const repeatedId = yield* arrows.mint(repeated)
      expect(repeatedId).toBe(parentId)
      expect(parentId).not.toBe(claim)
      const changed = yield* Effect.forEach(
        [
          Core.make(Struct.assign(core, { scope: "other" })),
          Core.make(Struct.assign(core, { proposition: { subject: 1, text: "changed" } })),
          Core.make(Struct.assign(core, { supersedes: O.some(id("d")) }))
        ],
        arrows.mint,
        { concurrency: 1 }
      )
      expect(A.every(changed, (minted) => minted !== claim)).toBe(true)
    })
  )

  it.effect(
    "L4-3 identity and native generation refusals append nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const core = coreAt({ at: 10 })
      const claim = yield* arrows.mint(core)
      const record = Claims.ClaimRecord.make({ claim: id("f"), core })
      const wire = yield* RecordJson.encodeEffect(record)
      const valid = Claims.ClaimRecord.make({ claim, core })
      const reasons = yield* Effect.all(
        [
          outcome(arrows.mint(Struct.assign(core, { logicalKey: "wrong" }))),
          outcome(arrows.decodeClaimRecord({})),
          outcome(arrows.decodeClaimRecord(wire)),
          outcome(arrows.encodeClaimRecord(record)),
          outcome(
            arrows.appendClaim({
              log: [],
              record: valid,
              generation: { activity: otherActivity, at: DateTime.makeUnsafe(0) }
            })
          )
        ],
        { concurrency: 1 }
      )
      expect(reasons).toEqual(["InvalidCore", "InvalidRecord", "KeyMismatch", "KeyMismatch", "GenerationMismatch"])
      const refused = yield* arrows.appendClaim({ log: [], record, generation: generationAt(0) })
      expect(AppendResult.guards.Refused(refused)).toBe(true)
    })
  )

  it.effect.prop(
    "L4-3 minted derivations are acyclic and separate challenges may cycle",
    [S.Int.check(S.isBetween({ minimum: 2, maximum: 12 }))],
    Effect.fnUntraced(function* ([size]): Effect.fn.Return<void, unknown, Digest.Digest> {
      const extend = Effect.fnUntraced(function* (step: {
        readonly chain: Chain
        readonly n: number
      }): Effect.fn.Return<Chain, ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
        const { chain, n } = step
        const core = coreAt({ at: n, subject: n, scope: "fixture", parents: chain.parents })
        const claim = yield* arrows.mint(core)
        const record = Claims.ClaimRecord.make({ claim, core })
        const appended = yield* arrows.appendClaim({ log: chain.log, record, generation: generationAt(0) })
        assertTrue(AppendResult.guards.Appended(appended))
        return { parents: HashSet.make(claim), log: appended.log, records: A.append(chain.records, record) }
      })
      const chain = yield* Effect.reduce(
        A.range(1, size),
        (): Chain => ({
          parents: HashSet.empty<ClaimId>(),
          log: A.empty<ClaimLogEntry>(),
          records: A.empty<ClaimRecord>()
        }),
        (current: Chain, n: number) => extend({ chain: current, n })
      )
      const graph = Graph.directed<ClaimId, string>((mutable) => {
        const nodes = HashMap.fromIterable(
          A.map(chain.records, (record): readonly [ClaimId, Graph.NodeIndex] => [
            record.claim,
            Graph.addNode(mutable, record.claim)
          ])
        )
        A.forEach(chain.records, (record) =>
          A.forEach(A.filter(A.fromIterable(record.core.derivedFrom), S.is(ClaimId)), (parent) =>
            Graph.addEdge(
              mutable,
              nodes.pipe(HashMap.get(parent), O.getOrThrow),
              nodes.pipe(HashMap.get(record.claim), O.getOrThrow),
              "derived"
            )
          )
        )
      })
      expect(Graph.isAcyclic(graph)).toBe(true)
      const claims = A.map(chain.records, (record) => record.claim)
      const left = O.getOrThrow(A.head(claims))
      const right = O.getOrThrow(A.last(claims))
      expect(
        Claims.Challenge.cases.ByActivity.make({ from: left, to: right, kind: "Rebut", generatedBy: activity }).from
      ).toBe(left)
      expect(
        Claims.Challenge.cases.ByPerson.make({
          from: right,
          to: left,
          kind: "Undercut",
          actor: "fixture",
          at: DateTime.makeUnsafe(0)
        }).from
      ).toBe(right)
    })
  )

  it.effect(
    "L4-3 production appends refuse missing and later derivation parents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const parentCore = coreAt({ at: 20, subject: 1 })
      const parentId = yield* arrows.mint(parentCore)
      const parent = Claims.ClaimRecord.make({ claim: parentId, core: parentCore })
      const childCore = coreAt({ at: 10, subject: 2, parents: HashSet.make(parent.claim) })
      const childId = yield* arrows.mint(childCore)
      const child = Claims.ClaimRecord.make({ claim: childId, core: childCore })
      const missing = yield* arrows.appendClaim({ log: [], record: child, generation: generationAt(0) })
      assertTrue(AppendResult.guards.Refused(missing))
      assertTrue(A.some(violationsOf(missing), ClaimLogViolation.guards.ParentMissing))
      const prefix = yield* arrows.appendClaim({ log: [], record: parent, generation: generationAt(0) })
      const later = yield* arrows.appendClaim({ log: prefix.log, record: child, generation: generationAt(0) })
      assertTrue(AppendResult.guards.Refused(later))
      deepStrictEqual(later.log, prefix.log)
      assertTrue(A.some(violationsOf(later), ClaimLogViolation.guards.ParentStartsLater))
    })
  )

  it.effect(
    "L4-3 promotion checks a document and runtime proofs while allowing unknown annotation generation time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Digest.Digest> {
      const proof = yield* verifyTextAnchor(
        VerifyTextAnchorInput.make({
          expectedSource: source,
          source,
          sourceText: "fact",
          anchor: TextAnchor.make({ startChar: 0, endChar: 4, quote: "fact" })
        })
      )
      const anchored = Anchored.make({ receipt: toTextAnchorVerificationReceipt(proof) })
      const occurrence = yield* mintOccurrenceId(anchored)
      const document = yield* codec.assemble({
        text: source,
        generation: { activity, at: O.none() },
        anchors: [anchored],
        annotations: [DocumentKinds.Sentence.case.make({ targets: HashSet.make(occurrence), body: Sentence.make({}) })]
      })
      const candidates = document.annotations.pipe(HashMap.keys, HashSet.fromIterable)
      const core = Core.make(Struct.assign(coreAt({ at: 10 }), { supportAtCreation: HashSet.make(occurrence) }))
      const options = {
        core,
        document,
        candidates,
        verified: [proof],
        generation: generationAt(0)
      }
      const proposed = yield* arrows.promote(options)
      expect(proposed.stance).toBe("Proposed")
      const falseReceipt = Anchored.make({
        receipt: Struct.assign(anchored.receipt, {
          anchor: TextAnchor.make(Struct.assign(anchored.receipt.anchor, { quote: "fake" }))
        })
      })
      const reasons = yield* Effect.all(
        [
          outcome(arrows.promote(Struct.assign(options, { generation: generationAt(11) }))),
          outcome(
            arrows.promote(
              Struct.assign(options, { generation: { activity: otherActivity, at: DateTime.makeUnsafe(0) } })
            )
          ),
          outcome(arrows.promote(Struct.assign(options, { candidates: HashSet.make(AnnotationId.make(id("f"))) }))),
          outcome(arrows.promote(Struct.assign(options, { verified: [] }))),
          outcome(arrows.promote(Struct.assign(options, { candidates: HashSet.empty() }))),
          outcome(
            arrows.promote(Struct.assign(options, { document: Struct.assign(document, { anchors: HashMap.empty() }) }))
          ),
          outcome(
            arrows.promote(
              Struct.assign(options, {
                document: Struct.assign(document, { anchors: HashMap.make([occurrence, falseReceipt]) })
              })
            )
          ),
          outcome(
            arrows.promote(
              Struct.assign(options, {
                document: Struct.assign(document, {
                  text: SourceTextIdentity.make(Struct.assign(source, { sourceRef: "other" }))
                })
              })
            )
          )
        ],
        { concurrency: 1 }
      )
      expect(reasons).toEqual([
        "GenerationMismatch",
        "GenerationMismatch",
        ...A.makeBy(6, () => "InvalidCreationSupport")
      ])
      const unsupported = yield* arrows.promote(
        Struct.assign(options, { core: coreAt({ at: 10 }), candidates: HashSet.empty<AnnotationId>(), verified: [] })
      )
      expect(HashSet.isEmpty(unsupported.core.supportAtCreation)).toBe(true)
    })
  )
})
