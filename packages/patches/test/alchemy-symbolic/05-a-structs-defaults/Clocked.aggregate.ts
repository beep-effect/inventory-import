/**
 * A meter whose reading starts from a default that is worked out when it is asked for. The prover cannot say what it
 * gives, and has to say so: a rule that rests on it is not proved.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/**
 * The meter reading and the starting steps
 *
 * **Details**
 *
 * The starting value is computed on demand.
 *
 * @see {@link Reading.Encoded} for the input fields `reading` and `steps`
 */
export const Reading = S.Struct({
  reading: S.Int.pipe(
    S.annotateKey({ description: "The meter reading" }),
    S.withConstructorDefault(Effect.suspend(() => Effect.succeed(0)))
  ),
  steps: S.Int.pipe(S.annotateKey({ description: "The steps used to start the meter" }))
}).annotate({ identifier: "Reading", description: "The meter reading and the starting steps" })
/** A reading, as code holds it. */
export type Reading = typeof Reading.Type
/** `Reading` on the wire. */
export declare namespace Reading {
  /**
   * The input representation of `Reading`.
   *
   * @see {@link Reading} for the schema that checks the input fields `reading` and `steps`
   * @category models
   */
  export type Encoded = { readonly reading: number; readonly steps: number }
}

/** A clocked meter was started. */
export class Clocked extends Domain.Event("Clocked", { steps: S.Int }) {}

/** Start a clocked meter. */
export class Clock extends Domain.Command("Clock", { input: { meterId: S.String, steps: S.Int }, events: [Clocked] }) {}

/** One clocked meter. */
export class ClockedMeter extends Domain.Aggregate("ClockedMeter", {
  id: S.String,
  state: Reading,
  initial: Reading.make({ steps: 0 }),
  transitions: {
    AClockedMeterReadsZero: ({ after }) => after.reading === 0
  },
  commands: [Clock],
  keyOf: (cmd) => cmd.meterId,
  decide: { Clock: (_meter, cmd) => [Clocked.make({ steps: cmd.steps })] },
  evolve: { Clocked: (_meter, event) => Reading.make({ steps: event.steps }) }
}) {}

/**
 * A meter enclosure with its reading
 *
 * @see {@link Enclosure.Encoded} for the input field `meter`
 */
export class Enclosure extends S.Opaque<Enclosure, { readonly brand: unique symbol }>()(
  S.Struct({
    meter: Reading.pipe(S.annotateKey({ description: "The reading and starting steps of the enclosed meter" }))
  }).annotate({ identifier: "Enclosure", description: "A meter enclosure with its reading" })
) {}
/** `Enclosure` on the wire. */
export declare namespace Enclosure {
  /**
   * The input representation of `Enclosure`.
   *
   * @see {@link Enclosure} for the schema that checks the input field `meter`
   * @category models
   */
  export interface Encoded {
    readonly meter: Reading.Encoded
  }
}

/** A clocked meter whose reading is supplied inside an outer struct. */
export class EnclosedMeter extends Domain.Aggregate("EnclosedMeter", {
  id: S.String,
  state: Enclosure,
  initial: Enclosure.make({ meter: { steps: 0 } }),
  transitions: {
    AnEnclosedMeterReadsZero: ({ after }) => after.meter.reading === 0
  },
  commands: [Clock],
  keyOf: (cmd) => cmd.meterId,
  decide: { Clock: (_meter, cmd) => [Clocked.make({ steps: cmd.steps })] },
  evolve: { Clocked: (_meter, event) => Enclosure.make({ meter: { steps: event.steps } }) }
}) {}
