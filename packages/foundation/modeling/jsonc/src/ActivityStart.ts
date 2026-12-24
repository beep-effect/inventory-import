/**
 * The facts of a `prov:Activity` run known when it starts, and the
 * `activity/v1` preimage that mints its `ActivityId` from exactly those
 * facts.
 *
 * **Details**
 *
 * What the run generated and when it ended stay outside the id, so the run's
 * outputs can name the activity that produced them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { IRI } from "@beep/iri/Iri"
import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { ActivityId, ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { WellFormedText } from "@beep/schema/WellFormedText"

import type { JsoncDigest } from "./JsoncFingerprint.ts"
import type { PreimageMintError } from "./Mint.ts"
import { definePreimage } from "./Mint.ts"
import { $I } from "./internal/identity.ts"

/**
 * The model pin or engine edition an activity run was associated with.
 *
 * **Details**
 *
 * The agent or engine a run was associated with: a model and its version, or an engine and its edition.
 *
 * **Example** (Pin a model run)
 *
 * ```ts
 * import { ActivityPin } from "@beep/jsonc/ActivityStart"
 *
 * const pin = ActivityPin.cases.Model.make({ model: "claude-opus-5-5", version: "2026-11-01" })
 *
 * pin._tag // => "Model"
 * ```
 *
 * @see {@link ActivityPin.Encoded} for the cases tagged `Engine` and `Model`
 * @category models
 */
export const ActivityPin = S.TaggedUnion({
  Engine: { engine: WellFormedText, edition: WellFormedText },
  Model: { model: WellFormedText, version: WellFormedText }
}).pipe(
  $I.annotate("ActivityPin", {
    description: "The model pin or engine edition an activity run was associated with."
  })
)

export type ActivityPin = typeof ActivityPin.Type
export declare namespace ActivityPin {
  /**
   * `ActivityPin` as it is encoded.
   *
   * @see {@link ActivityPin} for the schema that checks the cases tagged `Engine` and `Model`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Engine"; readonly engine: string; readonly edition: string }
    | { readonly _tag: "Model"; readonly model: string; readonly version: string }
}

const PromptDigest = Sha256PrefixedDigest.pipe(
  $I.annotate("PromptDigest", { description: "Digest of the prompt, when the run is a model call." })
)

const OptionalPromptDigest = PromptDigest.pipe(
  S.annotateKey({ description: "Digest of the prompt, when the run is a model call." }),
  S.OptionFromOptionalKey,
  $I.annotate("OptionalPromptDigest", { description: "The prompt's digest, a key the record may leave out." })
)

/**
 * The fields of an activity known when it starts. An activity record that
 * carries more, such as its outputs and end time, spreads these fields so the
 * id hashes exactly the same facts.
 *
 * **Example** (Extend the start fields)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ActivityStartFields } from "@beep/jsonc/ActivityStart"
 * import * as R from "effect/Record"
 *
 * const Activity = S.Struct({ ...ActivityStartFields, ended: S.DateTimeUtcFromMillis })
 *
 * R.size(Activity.fields) // => 6
 * ```
 *
 * @category models
 */
export const ActivityStartFields = {
  operation: IRI.pipe(
    $I.annotate("Operation", { description: "The IRI of the registry term naming the operation." }),
    S.annotateKey({ description: "The IRI of the registry term naming the operation." })
  ),
  pin: ActivityPin,
  promptDigest: OptionalPromptDigest,
  used: CanonicalHashSet(ContentHash).pipe(
    $I.annotate("Used", { description: "Entities the run read." }),
    S.annotateKey({ description: "Entities the run read." })
  ),
  started: S.DateTimeUtcFromMillis.pipe(
    $I.annotate("Started", { description: "When the run started, in epoch milliseconds." }),
    S.annotateKey({ description: "When the run started, in epoch milliseconds." })
  )
}

/**
 * The start-time facts of one activity run.
 *
 * **Details**
 *
 * What is known when one activity run starts.
 *
 * **Example** (Record a run start)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import { IRI } from "@beep/iri/Iri"
 * import { ActivityPin, ActivityStart } from "@beep/jsonc/ActivityStart"
 *
 * const start = ActivityStart.make({
 *   operation: IRI.make("https://example.org/ops/extract"),
 *   pin: ActivityPin.cases.Engine.make({ engine: "langextract", edition: "1.0.0" }),
 *   promptDigest: O.none(),
 *   used: HashSet.empty(),
 *   started: DateTime.makeUnsafe(0),
 * })
 *
 * start.pin._tag // => "Engine"
 * ```
 *
 * @see {@link ActivityStart.Encoded} for fields such as `operation` and `pin`
 * @category models
 */
export class ActivityStart extends S.Opaque<ActivityStart, { readonly brand: unique symbol }>()(
  S.Struct(ActivityStartFields).pipe(
    $I.annotate("ActivityStart", { description: "The start-time facts of one activity run." })
  )
) {}
export declare namespace ActivityStart {
  /**
   * `ActivityStart` as it is encoded.
   *
   * @see {@link ActivityStart} for the schema that checks fields such as `operation` and `pin`
   * @category models
   */
  export interface Encoded {
    readonly operation: string
    readonly pin:
      | { readonly _tag: "Engine"; readonly engine: string; readonly edition: string }
      | { readonly _tag: "Model"; readonly model: string; readonly version: string }
    readonly used: readonly `sha256:${string}`[]
    readonly started: number
    readonly promptDigest?: `sha256:${string}`
  }
}

/**
 * The start-time fields of any record that carries them: an
 * {@link ActivityStart}, or an activity record that spreads
 * {@link ActivityStartFields}.
 *
 * @category models
 */
export type ActivityStartView = S.Struct.Type<typeof ActivityStartFields>

/**
 * The `activity/v1` preimage after the domain tag: operation, pin, prompt
 * digest or `null`, the used ids in ascending order, and the start time in
 * epoch milliseconds.
 *
 * **Details**
 *
 * The committed golden pins the bytes. Changing an element, its encoding or
 * the order bumps the tag to `activity/v2`.
 *
 * **Example** (Read the domain tag)
 *
 * ```ts
 * import { ActivityPreimage } from "@beep/jsonc/ActivityStart"
 *
 * ActivityPreimage.domainTag // => "activity/v1"
 * ```
 *
 * @category constants
 */
export const ActivityPreimage = definePreimage({
  domainTag: DomainTag.make("activity/v1"),
  schema: S.Tuple([
    IRI,
    ActivityPin,
    S.OptionFromNullOr(Sha256PrefixedDigest),
    CanonicalHashSet(ContentHash),
    S.DateTimeUtcFromMillis
  ]),
  golden: {
    preimage: [
      "https://example.org/ops/extract",
      ActivityPin.cases.Model.make({ model: "claude-opus-5-5", version: "2026-11-01" }),
      "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      [
        "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
        "sha256:fcde2b2edba56bf408601fb721fe9b5c338d10ee429ea04fae5511b68fbf8fb9"
      ],
      1_763_510_400_000
    ],
    hash: ContentHash.make("sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388")
  }
})

const toPreimage = (start: ActivityStartView): (typeof ActivityPreimage.schema)["Type"] => [
  start.operation,
  start.pin,
  start.promptDigest,
  start.used,
  start.started
]

/**
 * Mint the id of a native activity run from its start-time facts.
 *
 * **Example** (Mint an activity id)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import { IRI } from "@beep/iri/Iri"
 * import { ActivityPin, ActivityStart, mintActivityId } from "@beep/jsonc/ActivityStart"
 * import * as Str from "effect/String"
 *
 * const start = ActivityStart.make({
 *   operation: IRI.make("https://example.org/ops/extract"),
 *   pin: ActivityPin.cases.Engine.make({ engine: "langextract", edition: "1.0.0" }),
 *   promptDigest: O.none(),
 *   used: HashSet.empty(),
 *   started: DateTime.makeUnsafe(0),
 * })
 *
 * const id = await Effect.runPromise(mintActivityId(start).pipe(Effect.provide(Digest.layerWebCrypto)))
 * Str.startsWith("sha256:")(id) // => true
 * ```
 *
 * @category constructors
 */
export const mintActivityId = Effect.fn("ActivityStart.mintActivityId")(function* (
  start: ActivityStartView
): Effect.fn.Return<ActivityId, PreimageMintError, Digest.Digest> {
  const hash = yield* ActivityPreimage.mint(toPreimage(start))
  return ActivityId.make(hash)
})

/**
 * {@link mintActivityId} over a caller-supplied synchronous SHA-256.
 *
 * **Example** (Mint an activity id synchronously)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { IRI } from "@beep/iri/Iri"
 * import { ActivityPin, ActivityStart, mintActivityIdResult } from "@beep/jsonc/ActivityStart"
 *
 * const start = ActivityStart.make({
 *   operation: IRI.make("https://example.org/ops/extract"),
 *   pin: ActivityPin.cases.Engine.make({ engine: "langextract", edition: "1.0.0" }),
 *   promptDigest: O.none(),
 *   used: HashSet.empty(),
 *   started: DateTime.makeUnsafe(0),
 * })
 * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
 *
 * Result.isSuccess(mintActivityIdResult(digest)(start)) // => true
 * ```
 *
 * @category constructors
 */
export const mintActivityIdResult =
  (digest: JsoncDigest) =>
  (start: ActivityStartView): Result.Result<ActivityId, PreimageMintError> =>
    Result.map(ActivityPreimage.mintResult(digest)(toPreimage(start)), ActivityId.make)
