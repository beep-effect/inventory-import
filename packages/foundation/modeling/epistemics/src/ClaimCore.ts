/**
 * Checked claim identity and promotion arrows over caller-bound core ingredients.
 *
 * **Details**
 *
 * The arrows mint a claim's `claim/v1` key from its canonical encoded core, decode and encode a claim record only
 * when its key re-mints, append a record to an immutable log, and promote a core whose creation support is proven by
 * an annotation document. The schemas they use live in `@beep/epistemics/ClaimCoreSchema`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { AnnotationDocumentView } from "@beep/annotation/AnnotationDocument"
import type { AnnotationId } from "@beep/annotation/AnnotationId"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { definePreimage } from "@beep/jsonc/Mint"
import { ActivityId, ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Anchored, OccurrenceId, mintOccurrenceId } from "@beep/text/Occurrence"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import type { VerifiedTextAnchor } from "@beep/text/VerifiedTextAnchor"
import { TextAnchorVerificationReceipt, toTextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"

import { ValidTime } from "./Claim/ClaimModel.ts"
import { ClaimId, makeClaimRecords } from "./ClaimCore.schema.ts"
import { AppendResult, ClaimLogEntry, ClaimLogViolation } from "./ClaimLog.schema.ts"
import { appendProjection, checkClaimLog } from "./ClaimLog.ts"
import type { SchemaIdentity } from "./Factory/FactoryModel.ts"
import { $I } from "./internal/identity.ts"

const sameSource = S.toEquivalence(SourceTextIdentity)
const sameReceipt = S.toEquivalence(TextAnchorVerificationReceipt)

const CoreRefusal = LiteralKit([
  "InvalidCore",
  "InvalidRecord",
  "KeyMismatch",
  "InvalidCreationSupport",
  "GenerationMismatch"
]).pipe($I.annotate("CoreRefusal", { description: "Sanitized reasons a core boundary refuses input." }))

/**
 * A refused claim identity or creation boundary.
 *
 * **Details**
 *
 * The failure is sanitized: input text and schema issue details do not escape.
 *
 * **Example** (Describing an invalid record)
 *
 * ```ts
 * import { ClaimCoreInvalid } from "@beep/epistemics/ClaimCore"
 *
 * ClaimCoreInvalid.make({ reason: "InvalidRecord" }).reason // => "InvalidRecord"
 * ```
 *
 * @category errors
 */
export class ClaimCoreInvalid extends S.TaggedError<ClaimCoreInvalid, { readonly brand: unique symbol }>(
  $I.id("ClaimCoreInvalid")
)("ClaimCoreInvalid", { reason: CoreRefusal }, { description: "A refused claim identity or creation boundary." }) {}

export declare namespace ClaimCoreInvalid {
  /**
   * Encoded representation of {@link ClaimCoreInvalid}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ClaimCoreInvalid"
    readonly reason: "InvalidCore" | "InvalidRecord" | "KeyMismatch" | "InvalidCreationSupport" | "GenerationMismatch"
  }
}

class ClaimGoldenAgent extends S.Opaque<ClaimGoldenAgent, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Person", { principal: S.String }).pipe(
    $I.annotate("ClaimGoldenAgent", { description: "The fixture agent of the golden preimage." })
  )
) {}
declare namespace ClaimGoldenAgent {
  export interface Encoded {
    readonly _tag: "Person"
    readonly principal: string
  }
}

/**
 * The declared one-core claim/v1 canonical JSON preimage and its independent golden vector.
 *
 * **Details**
 *
 * The golden preimage and hash are pinned: a claim key minted elsewhere must keep these bytes.
 *
 * **Example** (Reading the identity version)
 *
 * ```ts
 * import { ClaimPreimage } from "@beep/epistemics/ClaimCore"
 *
 * ClaimPreimage.domainTag // => "claim/v1"
 * ```
 *
 * @category constants
 */
export const ClaimPreimage = definePreimage({
  domainTag: DomainTag.make("claim/v1"),
  schema: S.Tuple([S.Json]),
  golden: {
    preimage: [
      {
        proposition: "synthetic",
        logicalKey: "synthetic",
        supportAtCreation: [],
        derivedFrom: [],
        generatedBy: "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        assertedBy: ClaimGoldenAgent.make({ principal: "fixture" }),
        valid: ValidTime.cases.Unknown.make({}),
        knowledgeStart: 1000,
        scope: "fixture"
      }
    ],
    hash: ContentHash.make("sha256:46578e04e3c49d614eb84edcabfef46126c96f7de4b50ee98a25a8b138106cd7")
  }
})

const coreViewFields = {
  logicalKey: S.NonEmptyString,
  scope: S.Union([S.String, S.Finite]),
  supportAtCreation: S.HashSet(OccurrenceId),
  derivedFrom: S.HashSet(ClaimId),
  supersedes: S.OptionFromOptionalKey(ClaimId),
  generatedBy: ActivityId,
  knowledgeStart: S.DateTimeUtcFromMillis,
  valid: ValidTime
}

type CoreView = S.Struct.Type<typeof coreViewFields>

interface Generation {
  readonly activity: ActivityId
  readonly at: DateTime.Utc
}

/**
 * Bind mint, checked codecs, promotion and immutable append to the caller's own claim schemas.
 *
 * **Details**
 *
 * `identity` names the record schemas and `ClaimCore` is the caller's core codec. Promotion checks the selected
 * annotations and the runtime verified anchors against their document. Annotation generation times may be absent;
 * the claim's own generation is separately explicit. A checked decode re-mints the encoded core before returning.
 * `appendClaim` takes the log, the record and the generation as one object.
 *
 * **Example** (Binding checked identity arrows)
 *
 * ```ts
 * import { makeClaimArrows } from "@beep/epistemics/ClaimCore"
 * import { makeClaimCore } from "@beep/epistemics/ClaimCoreSchema"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const binding = makeClaimCore({
 *   identity: Identity.make("@beep/scratch"),
 *   proposition: S.NonEmptyString,
 *   ids: {
 *     logicalKey: (proposition) => proposition,
 *     scope: S.NonEmptyString,
 *     principal: S.NonEmptyString,
 *     action: S.NonEmptyString,
 *     revision: S.NonEmptyString
 *   }
 * })
 * typeof makeClaimArrows(binding).mint // => "function"
 * ```
 *
 * @category constructors
 */
export const makeClaimArrows = <
  CoreCodec extends S.Top & {
    readonly Type: CoreView
    readonly DecodingServices: never
    readonly EncodingServices: never
  }
>(binding: {
  readonly identity: SchemaIdentity
  readonly ClaimCore: CoreCodec
}) => {
  const { ClaimRecord, ProposedClaimRecord } = makeClaimRecords({ identity: binding.identity, core: binding.ClaimCore })
  type Core = CoreCodec["Type"]
  type Record = InstanceType<typeof ClaimRecord>
  type Proposed = InstanceType<typeof ProposedClaimRecord>
  const CoreJson = S.toCodecJson(binding.ClaimCore).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
  const RecordJson = S.toCodecJson(ClaimRecord).pipe(
    withStatics((schema) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
  const invalidCore = () => ClaimCoreInvalid.make({ reason: "InvalidCore" })
  const invalidRecord = () => ClaimCoreInvalid.make({ reason: "InvalidRecord" })
  const invalidSupport = () => ClaimCoreInvalid.make({ reason: "InvalidCreationSupport" })

  const mint = Effect.fn("ClaimCore.mint")(function* (
    core: Core
  ): Effect.fn.Return<ClaimId, ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
    const encoded = yield* CoreJson.encodeEffect(core).pipe(Effect.mapError(invalidCore))
    const hash = yield* ClaimPreimage.mint([encoded])
    return ClaimId.make(hash)
  })

  const decodeClaimRecord = Effect.fn("ClaimCore.decodeChecked")(function* (
    input: unknown
  ): Effect.fn.Return<Record, ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
    const record = yield* RecordJson.decodeUnknownEffect(input).pipe(Effect.mapError(invalidRecord))
    const claim = yield* mint(record.core)
    if (!Eq.equals(claim, record.claim)) return yield* ClaimCoreInvalid.make({ reason: "KeyMismatch" })
    return record
  })

  const encodeClaimRecord = Effect.fn("ClaimCore.encodeChecked")(function* (
    record: Record
  ): Effect.fn.Return<(typeof RecordJson)["Encoded"], ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
    const claim = yield* mint(record.core)
    if (!Eq.equals(claim, record.claim)) return yield* ClaimCoreInvalid.make({ reason: "KeyMismatch" })
    return yield* RecordJson.encodeEffect(record).pipe(Effect.mapError(invalidRecord))
  })

  const appendClaim = Effect.fn("ClaimCore.append")(function* (options: {
    readonly log: ReadonlyArray<ClaimLogEntry>
    readonly record: Record
    readonly generation: Generation
  }): Effect.fn.Return<AppendResult, ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
    const { log, record, generation } = options
    const violations = checkClaimLog(log)
    if (A.isReadonlyArrayNonEmpty(violations)) return AppendResult.cases.Refused.make({ log, violations })
    const claim = yield* mint(record.core)
    if (!Eq.equals(claim, record.claim)) {
      return AppendResult.cases.Refused.make({
        log,
        violations: [ClaimLogViolation.cases.CoreKeyMismatch.make({ claim: record.claim })]
      })
    }
    if (!Eq.equals(record.core.generatedBy, generation.activity)) {
      return yield* ClaimCoreInvalid.make({ reason: "GenerationMismatch" })
    }
    const core = record.core
    return appendProjection(
      log,
      ClaimLogEntry.make({
        claim,
        scope: core.scope,
        logicalKey: core.logicalKey,
        supersedes: core.supersedes,
        derivedFrom: core.derivedFrom,
        knowledgeStart: core.knowledgeStart,
        generatedAt: generation.at,
        valid: core.valid
      })
    )
  })

  const promote = Effect.fn("ClaimCore.promote")(function* (options: {
    readonly core: Core
    readonly document: AnnotationDocumentView
    readonly candidates: HashSet.HashSet<AnnotationId>
    readonly verified: ReadonlyArray<VerifiedTextAnchor>
    readonly generation: Generation
  }): Effect.fn.Return<Proposed, ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
    const { core, document, candidates, verified, generation } = options
    if (
      !Eq.equals(core.generatedBy, generation.activity) ||
      DateTime.isGreaterThan(generation.at, core.knowledgeStart)
    ) {
      return yield* ClaimCoreInvalid.make({ reason: "GenerationMismatch" })
    }
    const targetSets = yield* candidates.pipe(
      Effect.forEach(
        (candidate: AnnotationId) =>
          document.annotations.pipe(
            HashMap.get(candidate),
            O.match({
              onNone: () => Effect.fail(invalidSupport()),
              onSome: (annotation) => Effect.succeed(annotation.targets)
            })
          ),
        { concurrency: 1 }
      )
    )
    const targets = A.reduce(targetSets, HashSet.empty<OccurrenceId>(), (all, found) => HashSet.union(all, found))
    const occurrences = yield* Effect.forEach(
      verified,
      Effect.fnUntraced(function* (
        proof: VerifiedTextAnchor
      ): Effect.fn.Return<OccurrenceId, ClaimCoreInvalid | PreimageMintError, Digest.Digest> {
        const receipt = toTextAnchorVerificationReceipt(proof)
        const occurrence = yield* mintOccurrenceId(Anchored.make({ receipt }))
        const stored = HashMap.get(document.anchors, occurrence)
        if (
          !sameSource(receipt.source, document.text) ||
          !O.exists(stored, (row) => sameReceipt(row.receipt, receipt))
        ) {
          return yield* invalidSupport()
        }
        return occurrence
      }),
      { concurrency: 1 }
    )
    const proven = HashSet.fromIterable(occurrences)
    if (!HashSet.isSubset(core.supportAtCreation, targets) || !HashSet.isSubset(core.supportAtCreation, proven)) {
      return yield* invalidSupport()
    }
    const claim = yield* mint(core)
    return ProposedClaimRecord.make({ claim, core, stance: "Proposed" })
  })

  return { mint, decodeClaimRecord, encodeClaimRecord, appendClaim, promote }
}
