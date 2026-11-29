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

/** Where a meter is: a room, and the floor it is on. */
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
  export type Encoded = { readonly room: string; readonly floor: number }
}

const MeterStatus = LiteralKit(["Idle", "Running"]).annotate({
  identifier: "MeterStatus",
  description: "Whether the meter has started"
})

/** A meter that was never started. */
export const Idle = S.Struct({
  status: S.tag(MeterStatus.Enum.Idle).pipe(S.annotateKey({ description: "The idle status" }))
}).annotate({ identifier: "Idle", description: "A meter that was never started" })
/** A meter that was never started, as code holds it. */
export type Idle = typeof Idle.Type
/** `Idle` on the wire. */
export declare namespace Idle {
  export type Encoded = { readonly status: "Idle" }
}

/** A meter that runs: what it reads, in which unit, and how many steps it was started with. */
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

/** A meter, idle or running. */
export const MeterState = MeterStatus.mapMembers(() => Tuple.make(Idle, Running)).pipe(
  S.annotate({ identifier: "MeterState", description: "An idle or running meter" }),
  S.toTaggedUnion("status")
)
/** A meter, idle or running, as code holds it. */
export type MeterState = typeof MeterState.Type
/** `MeterState` on the wire. */
export declare namespace MeterState {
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
