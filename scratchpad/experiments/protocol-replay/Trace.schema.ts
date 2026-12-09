/**
 * The parts of a Quint trace (the ITF format of `quint run --mbt --out-itf`) the replay reads: each state's model
 * state, the action taken to reach it and the item that action picked.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Identity from "@beep/identity/Identity"

const $I = Identity.make("@inventory/scratchpad")

/** A map of the model's items to a status, as ITF writes a map. */
export class StatusMap extends S.Opaque<StatusMap, { readonly brand: unique symbol }>()(
  S.Struct({ "#map": S.Array(S.Tuple([S.String, S.String])) }).pipe(
    $I.annotate("StatusMap", { description: "Each item of the model with its status, as ITF writes a map" })
  )
) {}
export declare namespace StatusMap {
  export interface Encoded {
    readonly "#map": ReadonlyArray<readonly [string, string]>
  }
}

/** A map of the model's items to a flag, as ITF writes a map. */
export class FlagMap extends S.Opaque<FlagMap, { readonly brand: unique symbol }>()(
  S.Struct({ "#map": S.Array(S.Tuple([S.String, S.Boolean])) }).pipe(
    $I.annotate("FlagMap", { description: "Each item of the model with a flag, as ITF writes a map" })
  )
) {}
export declare namespace FlagMap {
  export interface Encoded {
    readonly "#map": ReadonlyArray<readonly [string, boolean]>
  }
}

/** What the driver compares of the model's state. */
export class Expected extends S.Opaque<Expected, { readonly brand: unique symbol }>()(
  S.Struct({ phase: S.String, item: StatusMap, rows: FlagMap }).pipe(
    $I.annotate("Expected", {
      description: "The import's phase, each item's status and which items ItemRows holds a row of"
    })
  )
) {}
export declare namespace Expected {
  export interface Encoded {
    readonly phase: string
    readonly item: StatusMap.Encoded
    readonly rows: FlagMap.Encoded
  }
}

/** The item an action picked, as ITF writes an Option. */
export class Picked extends S.Opaque<Picked, { readonly brand: unique symbol }>()(
  S.Struct({ tag: S.String, value: S.Unknown }).pipe(
    $I.annotate("Picked", { description: "The item an action picked: tag Some with the item, or None" })
  )
) {}
export declare namespace Picked {
  export interface Encoded {
    readonly tag: string
    readonly value: unknown
  }
}

/** One state of a trace, keyed as Quint writes it: the model's variable is `<main>::confirmWalk::s`. */
export class TraceState extends S.Opaque<TraceState, { readonly brand: unique symbol }>()(
  S.Struct({
    "asCoded::confirmWalk::s": Expected,
    "mbt::actionTaken": S.String,
    "mbt::nondetPicks": S.Struct({ i: Picked })
  }).pipe($I.annotate("TraceState", { description: "One state of a trace: the model's state, its action and pick" }))
) {}
export declare namespace TraceState {
  export interface Encoded {
    readonly "asCoded::confirmWalk::s": Expected.Encoded
    readonly "mbt::actionTaken": string
    readonly "mbt::nondetPicks": { readonly i: Picked.Encoded }
  }
}

/** A trace's states. */
export class TraceFile extends S.Opaque<TraceFile, { readonly brand: unique symbol }>()(
  S.Struct({ states: S.Array(TraceState) }).pipe(
    $I.annotate("TraceFile", { description: "A trace Quint wrote of the model: its states in order" })
  )
) {}
export declare namespace TraceFile {
  export interface Encoded {
    readonly states: ReadonlyArray<TraceState.Encoded>
  }
}

/** A trace file's text, decoded. */
export const TraceText = S.fromJsonString(TraceFile)
