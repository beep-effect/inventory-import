/**
 * One request to the assistant and what came of it, as the conversation keeps it in this browser.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { $I } from "../../internal/identity.ts"
import { overtaken, takeBack } from "../ViewPatch.rules.ts"
import { Applied } from "./Applied.value.ts"
import type { ViewState } from "./ViewState.value.ts"

/**
 * A request and its recorded outcome
 *
 * **Details**
 *
 * `answeredBy` is kept as its case, not as a name. `applied` lists the changes the request made and starts empty; `undone` starts false, and `undo` sets it while marking every applied change removed.
 *
 * @see {@link Entry.Encoded} for fields such as `id` and `prompt`
 * @category models
 */
export class Entry extends S.Opaque<Entry, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    prompt: S.String,
    outcome: S.Literals(["Applied", "Refused", "Failed"]),
    // Who answered, kept as its case: the rules are told from a model by the case, never by a name a model could have.
    answeredBy: S.OptionFromNullOr(AnsweredBy),
    note: S.OptionFromNullOr(S.String),
    reason: S.OptionFromNullOr(S.String),
    applied: S.Array(Applied).pipe(S.withConstructorDefault(Effect.succeed([]))),
    undone: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false)))
  }).pipe($I.annotate("Entry", { description: "A request and its recorded outcome" }))
) {
  /** Take back a request's changes while keeping any later changes still in force. */
  static undo(input: {
    readonly entry: Entry
    readonly now: ViewState
    readonly before: ReadonlyArray<Applied>
    readonly after: ReadonlyArray<ViewChange>
  }): { readonly entry: Entry; readonly next: ViewState } {
    const { entry, now, before, after } = input
    const next = A.reduceRight(entry.applied, now, (view, one, index) =>
      one.removed || overtaken(one.change, after)
        ? view
        : takeBack(view, one, [...before, ...A.take(entry.applied, index)])
    )
    const applied = A.map(entry.applied, (one) =>
      one.removed ? one : Applied.make(Struct.assign(one, { removed: true }))
    )
    return { entry: Entry.make(Struct.assign(entry, { undone: true, applied })), next }
  }
}
export declare namespace Entry {
  /**
   * The encoded form accepted by the `Entry` schema.
   *
   * @see {@link Entry} for the schema that checks fields such as `id` and `prompt`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly prompt: string
    readonly outcome: "Applied" | "Refused" | "Failed"
    readonly answeredBy: AnsweredBy.Encoded | null
    readonly note: string | null
    readonly reason: string | null
    readonly applied: ReadonlyArray<Applied.Encoded>
    readonly undone: boolean
  }
}
