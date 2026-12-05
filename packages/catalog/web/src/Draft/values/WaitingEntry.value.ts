/**
 * One import's waiting rows as this browser keeps them, in the current form and the older ones.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { OlderHeld } from "./OlderHeld.value.ts"
import { StoredDecision } from "./StoredDecision.value.ts"
import { StoredLine } from "./StoredLine.value.ts"
import { StoredSeveral } from "./StoredSeveral.value.ts"
import { StoredSide } from "./StoredSide.value.ts"

/**
 * One import's waiting rows as this browser keeps them, current and older forms
 *
 * **Details**
 *
 * One import's waiting rows as this browser keeps them: what waits (`waits`), the lines, and what was left over
 * (`rows`, `beside`, `theirs`). Read too as an older page of the app kept them: what waited in `rows`, with one revision
 * for all of them or one each (`madeOn`), the values seen apart, and the rows on hold (`held`).
 *
 * @category models
 */
export class WaitingEntry extends S.Opaque<WaitingEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    waits: S.Record(S.String, StoredSide).pipe(S.OptionFromOptionalKey),
    lines: S.Record(S.String, StoredLine).pipe(S.OptionFromOptionalKey),
    confirms: S.Int.pipe(S.OptionFromNullOr, S.OptionFromOptionalKey),
    leftOver: S.Boolean,
    rows: S.Record(S.String, StoredDecision),
    beside: S.Record(S.String, StoredSeveral).pipe(S.OptionFromOptionalKey),
    theirs: S.Record(S.String, StoredDecision).pipe(S.OptionFromOptionalKey),
    madeOn: S.Union([S.Int, S.Record(S.String, S.Int)]),
    seen: S.Record(S.String, StoredSeveral).pipe(S.OptionFromOptionalKey),
    held: S.Record(S.String, OlderHeld).pipe(S.OptionFromOptionalKey),
    fileName: S.OptionFromOptionalKey(S.String)
  }).pipe(
    $I.annotate("WaitingEntry", {
      description: "One import's waiting rows as this browser keeps them, current and older forms"
    })
  )
) {}
export declare namespace WaitingEntry {
  /**
   * The encoded form accepted by the `WaitingEntry` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly waits?: Readonly<Record<string, StoredSide.Encoded>>
    readonly lines?: Readonly<Record<string, StoredLine.Encoded>>
    readonly confirms?: number | null
    readonly leftOver: boolean
    readonly rows: Readonly<Record<string, StoredDecision.Encoded>>
    readonly beside?: Readonly<Record<string, StoredSeveral.Encoded>>
    readonly theirs?: Readonly<Record<string, StoredDecision.Encoded>>
    readonly madeOn: number | Readonly<Record<string, number>>
    readonly seen?: Readonly<Record<string, StoredSeveral.Encoded>>
    readonly held?: Readonly<Record<string, OlderHeld.Encoded>>
    readonly fileName?: string
  }
}
