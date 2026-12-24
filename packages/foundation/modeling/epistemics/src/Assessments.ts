/**
 * Total owner-defined assessment coordinates and codec-checked, no-op refusals.
 *
 * **Details**
 *
 * An owner declares one codec per coordinate. Every coordinate is present in a record, either assessed with a
 * decoded value or unassessed with its reason, so an unknown value never passes a gate.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import type * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { AbsenceReason } from "@beep/schema/Signal"

import type { FieldSchema, SchemaIdentity } from "./Factory/FactoryModel.ts"
import { $I } from "./internal/identity.ts"

const assessment = <V extends S.Top>(value: V) => {
  const field: S.Codec<V["Type"], V["Encoded"], V["DecodingServices"], V["EncodingServices"]> = value
  return S.TaggedUnion({ Assessed: { value: field }, Unassessed: { reason: AbsenceReason } })
}

interface AssessmentLambda extends Struct.Lambda {
  readonly "~lambda.out": this["~lambda.in"] extends S.Top ? ReturnType<typeof assessment<this["~lambda.in"]>> : never
  <V extends S.Top>(value: V): ReturnType<typeof assessment<V>>
}

const assessmentLambda = Struct.lambda<AssessmentLambda>(assessment)

class AnyAssessed extends S.Opaque<AnyAssessed, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Assessed", { value: S.Unknown }).pipe(
    $I.annotate("AnyAssessed", { description: "An assessed coordinate whose value is not yet read." })
  )
) {
  static readonly is = S.is(AnyAssessed)
}
declare namespace AnyAssessed {
  export interface Encoded {
    readonly _tag: "Assessed"
    readonly value: unknown
  }
}

class AssessedRecordUnreadable extends S.TaggedError<AssessedRecordUnreadable, { readonly brand: unique symbol }>(
  $I.id("AssessedRecordUnreadable")
)(
  "AssessedRecordUnreadable",
  {},
  { description: "A record built from a decoded record and a decoded coordinate value does not read back." }
) {}

/**
 * Every declared coordinate is present; unknown is never a passing observation.
 *
 * **Details**
 *
 * The struct has one field per declared coordinate, each assessed with a value its codec decodes or unassessed with
 * an absence reason. `identity` names the struct.
 *
 * **Example** (Rejecting a missing coordinate)
 *
 * ```ts
 * import { makeAssessments } from "@beep/epistemics/Assessments"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const Coordinates = makeAssessments({ identity: Identity.make("@beep/scratch"), coordinates: { score: S.Int } })
 * S.is(Coordinates)({}) // => false
 * ```
 *
 * @category constructors
 */
export const makeAssessments = <const Coords extends R.ReadonlyRecord<string, S.Top>>(options: {
  readonly identity: SchemaIdentity
  readonly coordinates: Coords
}) =>
  S.Struct(Struct.map(options.coordinates, assessmentLambda)).pipe(
    options.identity.annotate("Assessments", {
      description: "Every declared coordinate is present; unknown is never a passing observation."
    })
  )

/**
 * The decoded total coordinate record, derived from the owner's schemas.
 *
 * @category models
 */
export type AssessmentsOf<Coords extends R.ReadonlyRecord<string, S.Top>> = ReturnType<
  typeof makeAssessments<Coords>
>["Type"]

/**
 * An owner policy with an explicit version, required coordinates and per-coordinate orders.
 *
 * **Example** (Describing a gate contract)
 *
 * ```ts
 * import type { Gate } from "@beep/epistemics/Assessments"
 * import type * as S from "effect/Schema"
 *
 * const nameOf = (gate: Gate<{ readonly score: typeof S.Int }>) => gate.name
 * typeof nameOf // => "function"
 * ```
 *
 * @category models
 */
export interface Gate<Coords extends R.ReadonlyRecord<string, S.Top>> {
  readonly name: string
  readonly order: { readonly [K in keyof Coords]: Order.Order<Coords[K]["Type"]> }
  readonly passes: (record: AssessmentsOf<Coords>) => boolean
  readonly requiredCoordinates: HashSet.HashSet<keyof Coords & string>
  readonly version: string
}

/**
 * A sanitized coordinate decode failure; no record was replaced.
 *
 * **Details**
 *
 * The refusal names the coordinate and a fixed issue sentence, never the sensitive input.
 *
 * **Example** (Describing a failed coordinate decode)
 *
 * ```ts
 * import { InvalidAssessment } from "@beep/epistemics/Assessments"
 *
 * InvalidAssessment.make({ coordinate: "score", issue: "Value does not match the declared codec." }).coordinate
 * // => "score"
 * ```
 *
 * @see {@link InvalidAssessment.Encoded} for fields such as `_tag` and `coordinate`
 * @category models
 */
export class InvalidAssessment extends S.Opaque<InvalidAssessment, { readonly brand: unique symbol }>()(
  S.TaggedStruct("InvalidAssessment", {
    coordinate: S.NonEmptyString.pipe(S.annotateKey({ description: "The coordinate whose value failed to decode." })),
    issue: S.NonEmptyString.pipe(S.annotateKey({ description: "A fixed sentence that carries no input." }))
  }).pipe(
    $I.annotate("InvalidAssessment", {
      description: "A sanitized coordinate decode failure; no record was replaced."
    })
  )
) {}

export declare namespace InvalidAssessment {
  /**
   * Encoded representation of {@link InvalidAssessment}.
   *
   * @see {@link InvalidAssessment} for the schema that checks fields such as `_tag` and `coordinate`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidAssessment"
    readonly coordinate: string
    readonly issue: string
  }
}

/**
 * Decode each encoded update through its owner's coordinate codec before evaluating a gate.
 *
 * **Details**
 *
 * A malformed value and a refused gate both return the original record. The gate's required coordinates must be
 * declared, and every coordinate must be assessed before the gate's predicate runs. The decoding services of each
 * coordinate stay on its update arrow. `identity` names the record and update schemas.
 *
 * **Example** (Binding a coordinate updater)
 *
 * ```ts
 * import { makeAssessmentArrows } from "@beep/epistemics/Assessments"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const arrows = makeAssessmentArrows({ identity: Identity.make("@beep/scratch"), coordinates: { score: S.Int } })
 * typeof arrows.updateAssessment // => "function"
 * ```
 *
 * @category constructors
 */
export const makeAssessmentArrows = <const Coords extends R.ReadonlyRecord<string, S.Top>>(options: {
  readonly identity: SchemaIdentity
  readonly coordinates: Coords
}) => {
  const Assessments = makeAssessments(options)
  type Record = (typeof Assessments)["Type"]
  // A declared schema keeps the decoded record as its own make input, so a case is made from a decoded record.
  const State: FieldSchema<Record, Record, Record> = S.declare<Record>(Assessments.pipe(S.toType, S.is))
  const UpdateResult = S.TaggedUnion({
    Updated: { record: State },
    Invalid: { record: State, refusal: InvalidAssessment },
    Refused: { record: State }
  }).pipe(
    options.identity.annotate("AssessmentUpdate", {
      description: "A coordinate replacement or refusal preserving the original record."
    })
  )
  type Update = (typeof UpdateResult)["Type"]
  const decodeState = S.decodeUnknownEffect(S.toType(Assessments))
  const updateAssessment = Effect.fn("Assessments.update")(function* <K extends keyof Coords & string>(update: {
    readonly record: Record
    readonly coordinate: K
    readonly input: unknown
    readonly gate: Gate<Coords>
  }): Effect.fn.Return<Update, never, Coords[K]["DecodingServices"]> {
    const { record, coordinate, input, gate } = update
    const decoded = yield* S.decodeUnknownEffect(Struct.get(options.coordinates, coordinate))(input).pipe(Effect.result)
    if (Result.isFailure(decoded)) {
      return UpdateResult.cases.Invalid.make({
        record,
        refusal: InvalidAssessment.make({
          coordinate,
          issue: "Value does not match the declared codec."
        })
      })
    }
    const candidate: unknown = { ...record, [coordinate]: AnyAssessed.make({ value: decoded.success }) }
    const next = yield* decodeState(candidate).pipe(
      Effect.catchTag("SchemaError", () => Effect.die(AssessedRecordUnreadable.make({})))
    )
    if (
      !HashSet.every(gate.requiredCoordinates, (required) => R.has(options.coordinates, required)) ||
      !R.every(next, AnyAssessed.is) ||
      !gate.passes(next)
    ) {
      return UpdateResult.cases.Refused.make({ record })
    }
    return UpdateResult.cases.Updated.make({ record: next })
  })
  return { Assessments, UpdateResult, updateAssessment }
}
