/**
 * The command that carries one choice made offline to the shared import, kept with its id from before the first send.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RequestId } from "@inventory/kernel/Ids"

import * as MatchColumn from "../../Import/commands/MatchColumn.command.ts"
import * as DecideRow from "../../Review/commands/DecideRow.command.ts"
import * as UndoRowStep from "../../Review/commands/UndoRowStep.command.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The command a choice becomes: a column's match, a decision on a row, or the undo that takes one back
 *
 * @see {@link ChoiceCommand.Encoded} for the cases tagged `MatchColumn`, `DecideRow` and `UndoRowStep`
 * @category models
 */
export const ChoiceCommand = S.Union([MatchColumn.Command, DecideRow.Command, UndoRowStep.Command]).pipe(
  $I.annotate("ChoiceCommand", {
    description: "The command a choice becomes: a column's match, a decision on a row, or the undo that takes one back"
  }),
  S.toTaggedUnion("_tag")
)
export type ChoiceCommand = typeof ChoiceCommand.Type
export declare namespace ChoiceCommand {
  /**
   * The `ChoiceCommand` shape as it is encoded.
   *
   * @see {@link ChoiceCommand} for the schema that checks the cases tagged `MatchColumn`, `DecideRow` and `UndoRowStep`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "MatchColumn"
        readonly importId: string
        readonly columns: string
        readonly saw: number
        readonly opening: number
        readonly step?: string | undefined
      }
    | DecideRow.Command.Encoded
    | UndoRowStep.Command.Encoded
}

/**
 * A command and the id it is sent under
 *
 * **Details**
 *
 * Both are saved before the first send, and every later send repeats them as they are. A command built again from a
 * newer read would be another choice.
 *
 * @see {@link FrozenCommand.Encoded} for the `id` and `command` fields
 * @category models
 */
export class FrozenCommand extends S.Opaque<FrozenCommand, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RequestId.annotateKey({ description: "The id every send of this command carries" }),
    command: ChoiceCommand.annotateKey({ description: "The command as it was first built" })
  }).pipe($I.annotate("FrozenCommand", { description: "A command and the id it is sent under" }))
) {}
export declare namespace FrozenCommand {
  /**
   * The `FrozenCommand` shape as it is encoded.
   *
   * @see {@link FrozenCommand} for the schema that checks the `id` and `command` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly command: ChoiceCommand.Encoded
  }
}
