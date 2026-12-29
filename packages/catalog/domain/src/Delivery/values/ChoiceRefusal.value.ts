/**
 * Why the shared import refused a choice made offline.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmedSince, ImportNotFound, MatchedSince, NotOpen } from "../../Import/Import.rejection.ts"
import { GroupedSince, UndoneSince } from "../../Review/Review.rejection.ts"
import { DecidedSince, NoLongerThere, PutBackSince } from "../../Review/commands/DecideRow.command.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Why the shared import refused a choice, by the model's own rules
 *
 * **Details**
 *
 * `NotPermitted` is not one of them. A role that is too low pauses the sharing and settles nothing, because the same
 * command may be accepted once the role returns.
 *
 * @see {@link ChoiceRefusal.Encoded} for the cases, including those tagged `ConfirmedSince` and `DecidedSince`
 * @category models
 */
export const ChoiceRefusal = S.Union([
  ImportNotFound,
  NotOpen,
  ConfirmedSince,
  MatchedSince,
  GroupedSince,
  DecidedSince,
  PutBackSince,
  NoLongerThere,
  UndoneSince
]).pipe(
  $I.annotate("ChoiceRefusal", { description: "Why the shared import refused a choice, by the model's own rules" }),
  S.toTaggedUnion("_tag")
)
export type ChoiceRefusal = typeof ChoiceRefusal.Type
export declare namespace ChoiceRefusal {
  /**
   * The `ChoiceRefusal` shape as it is encoded.
   *
   * @see {@link ChoiceRefusal} for the schema that checks the cases, including `ConfirmedSince` and `DecidedSince`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "ImportNotFound"; readonly reason: { readonly _tag: "MissingImport" } }
    | { readonly _tag: "NotOpen" }
    | { readonly _tag: "ConfirmedSince" }
    | { readonly _tag: "MatchedSince"; readonly matching: number }
    | { readonly _tag: "GroupedSince" }
    | { readonly _tag: "DecidedSince"; readonly by: string; readonly change: number }
    | { readonly _tag: "PutBackSince"; readonly by: string; readonly change: number }
    | { readonly _tag: "NoLongerThere" }
    | { readonly _tag: "UndoneSince"; readonly by: string; readonly change: number }
}
