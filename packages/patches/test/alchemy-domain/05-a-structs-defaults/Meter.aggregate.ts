/**
 * A meter whose state leaves its status, its reading and its unit to their constructor defaults: `evolve` names only
 * what the event gives, and a place held inside the state leaves its floor to a default too.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * The room and floor where the meter is installed
 *
 * @see {@link Place.Encoded} for the input fields `room` and `floor`
 */
export const Place = S.Struct({
  room: S.String.pipe(S.annotateKey({ description: "The room where the meter is installed" })),
  floor: S.Int.pipe(
    S.annotateKey({ description: "The floor of the room" }),
    S.withConstructorDefault(Effect.succeed(1))
  )
}).annotate({ identifier: "Place", description: "The room and floor where the meter is installed" })
/** Where a meter is, as code holds it. */
export type Place = typeof Place.Type
/** `Place` on the wire. */
export declare namespace Place {
  /**
   * The input representation of `Place`.
   *
   * @see {@link Place} for the schema that checks the input fields `room` and `floor`
   * @category models
   */
  export type Encoded = { readonly room: string; readonly floor: number }
}

const MeterStatus = LiteralKit(["Idle", "Running"]).annotate({
  identifier: "MeterStatus",
  description: "Whether the meter has started"
})

/**
 * A meter that was never started
 *
 * @see {@link Idle.Encoded} for the input field `status`
 */
export const Idle = S.Struct({
  status: S.tag(MeterStatus.Enum.Idle).pipe(S.annotateKey({ description: "The idle status" }))
}).annotate({ identifier: "Idle", description: "A meter that was never started" })
/** A meter that was never started, as code holds it. */
export type Idle = typeof Idle.Type
/** `Idle` on the wire. */
export declare namespace Idle {
  /**
   * The input representation of `Idle`.
   *
   * @see {@link Idle} for the schema that checks the input field `status`
   * @category models
   */
  export type Encoded = { readonly status: "Idle" }
}

/**
 * A running meter and its readings
 *
 * **Details**
 *
 * A meter that runs: what it reads, in which unit, and how many steps it was started with.
 *
 * @see {@link Running.Encoded} for input fields such as `status` and `reading`
 */
export const Running = S.Struct({
  status: S.tag(MeterStatus.Enum.Running).pipe(S.annotateKey({ description: "The running status" })),
  reading: S.Int.pipe(S.annotateKey({ description: "The meter reading" }), S.withConstructorDefault(Effect.succeed(0))),
  unit: S.String.pipe(
    S.annotateKey({ description: "The unit of the reading" }),
    S.withConstructorDefault(Effect.succeed("kWh"))
  ),
  sealed: S.Boolean.pipe(
    S.annotateKey({ description: "Whether the meter is sealed" }),
    S.withConstructorDefault(Effect.succeed(true))
  ),
  steps: S.Int.pipe(S.annotateKey({ description: "The steps used to start the meter" })),
  place: Place.pipe(S.annotateKey({ description: "Where the meter is installed" })),
  label: S.NullOr(S.String).pipe(
    S.annotateKey({ description: "The optional display label of the meter" }),
    S.withConstructorDefault(Effect.succeed(null))
  ),
  multiplier: S.Int.pipe(
    S.annotateKey({ description: "The multiplier supplied when starting the meter" }),
    S.withConstructorDefault(Effect.succeed(1))
  )
}).annotate({ identifier: "Running", description: "A running meter and its readings" })
/** A meter that runs, as code holds it. */
export type Running = typeof Running.Type
/** `Running` on the wire. */
export declare namespace Running {
  /**
   * The input representation of `Running`.
   *
   * @see {@link Running} for the schema that checks input fields such as `status` and `reading`
   * @category models
   */
  export type Encoded = {
    readonly status: "Running"
    readonly reading: number
    readonly unit: string
    readonly sealed: boolean
    readonly steps: number
    readonly place: Place.Encoded
    readonly label: string | null
    readonly multiplier: number
  }
}

/**
 * An idle or running meter
 *
 * @see {@link MeterState.Encoded} for the `Idle.Encoded | Running.Encoded` input
 */
export const MeterState = MeterStatus.mapMembers(() => Tuple.make(Idle, Running)).pipe(
  S.annotate({ identifier: "MeterState", description: "An idle or running meter" }),
  S.toTaggedUnion("status")
)
/** A meter, idle or running, as code holds it. */
export type MeterState = typeof MeterState.Type
/** `MeterState` on the wire. */
export declare namespace MeterState {
  /**
   * The input representation of `MeterState`.
   *
   * @see {@link MeterState} for the schema that checks the `Idle.Encoded | Running.Encoded` input
   * @category models
   */
  export type Encoded = Idle.Encoded | Running.Encoded
}

/** A meter was started. */
export class Started extends Domain.Event("Started", { steps: S.Int, room: S.String }) {}

/** Start a meter. */
export class Start extends Domain.Command("Start", {
  input: { meterId: S.String, steps: S.Int, room: S.String },
  events: [Started]
}) {}

/** One meter. */
export class Meter extends Domain.Aggregate("Meter", {
  id: S.String,
  state: MeterState,
  initial: Idle.make({}),
  transitions: {
    AStartedMeterReadsZero: ({ after }) => !MeterState.guards.Running(after) || after.reading === 0,
    AStartedMeterCountsInKilowattHours: ({ after }) => !MeterState.guards.Running(after) || after.unit === "kWh",
    AStartedMeterIsSealed: ({ after }) => !MeterState.guards.Running(after) || after.sealed,
    AStartedMeterIsOnTheFirstFloor: ({ after }) => !MeterState.guards.Running(after) || after.place.floor === 1,
    AStartedMeterHasNoLabel: ({ after }) => !MeterState.guards.Running(after) || S.is(S.Null)(after.label),
    AStartedMeterKeepsItsSuppliedMultiplier: ({ after }) => !MeterState.guards.Running(after) || after.multiplier === 2,
    AStartedMeterReadsOne: ({ after }) => !MeterState.guards.Running(after) || after.reading === 1,
    AStartedMeterIsOnTheSecondFloor: ({ after }) => !MeterState.guards.Running(after) || after.place.floor === 2
  },
  commands: [Start],
  keyOf: (cmd) => cmd.meterId,
  decide: { Start: (_meter, cmd) => [Started.make({ steps: cmd.steps, room: cmd.room })] },
  evolve: {
    Started: (_meter, event) => Running.make({ steps: event.steps, place: { room: event.room }, multiplier: 2 })
  }
}) {}
