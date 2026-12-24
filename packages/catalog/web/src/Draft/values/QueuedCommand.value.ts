/**
 * The model command a queued review press carries.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"

import { $I } from "../../internal/identity.ts"

/**
 * The model command carried by a queued review press
 *
 * **Details**
 *
 * The union is closed so callers can branch with its guards.
 *
 * @see {@link QueuedCommand.Encoded} for the input alternatives including `DecideRow.Command.Encoded` and `UndoRowStep.Command.Encoded`
 * @category models
 */
export const QueuedCommand = S.Union([
  DecideRow.Command,
  UndoRowStep.Command,
  DecideGroup.Command,
  UndoGroup.Command
]).pipe(
  $I.annotate("QueuedCommand", { description: "The model command carried by a queued review press" }),
  S.toTaggedUnion("_tag")
)
export type QueuedCommand = typeof QueuedCommand.Type
export declare namespace QueuedCommand {
  /**
   * The encoded form accepted by the `QueuedCommand` schema.
   *
   * @see {@link QueuedCommand} for the schema that distinguishes the cases including `DecideRow.Command.Encoded` and `UndoRowStep.Command.Encoded`
   * @category models
   */
  export type Encoded =
    | DecideRow.Command.Encoded
    | UndoRowStep.Command.Encoded
    | DecideGroup.Command.Encoded
    | UndoGroup.Command.Encoded
}
