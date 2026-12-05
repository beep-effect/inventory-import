/**
 * Send a tab's staged review command with the id it already persisted.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"

import { $I } from "../internal/identity.ts"
import { outcomeOf } from "./ReviewActOutcome.rules.ts"
import { Outcome } from "./values/Outcome.value.ts"
import type { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

/**
 * Dispatch through the four member commands, preserving the same id across transport retries and reloads.
 *
 * @category programs
 */
export const sendQueuedReviewAct = ({ client, act }: { readonly client: Client; readonly act: QueuedReviewAct }) => {
  const { command, commandId } = act
  const options = { commandId }
  return Match.value(command).pipe(
    Match.tagsExhaustive({
      DecideRow: (command) => client.DecideRow(command, options),
      UndoRowStep: (command) => client.UndoRowStep(command, options),
      DecideGroup: (command) => client.DecideGroup(command, options),
      UndoGroup: (command) => client.UndoGroup(command, options)
    })
  )
}

const rowRefused = S.is(S.Union(DecideRow.Command.rejects))
const rowUndoRefused = S.is(S.Union(UndoRowStep.Command.rejects))
const groupRefused = S.is(S.Union(DecideGroup.Command.rejects))
const groupUndoRefused = S.is(S.Union(UndoGroup.Command.rejects))

/**
 * A refused review act and its queue disposition
 *
 * **Details**
 *
 * A model refusal with the disposition for the act that produced it.
 *
 * @category errors
 */
export class QueuedActRefused extends S.TaggedError<QueuedActRefused, { readonly brand: unique symbol }>(
  $I.id("QueuedActRefused")
)(
  "QueuedActRefused",
  {
    outcome: Outcome.annotateKey({ description: "What the queue does with the refused act" }),
    rejection: S.Unknown.annotateKey({ description: "The command's declared rejection" })
  },
  { description: "A refused review act and its queue disposition" }
) {}

export declare namespace QueuedActRefused {
  /**
   * The encoded form accepted by the `QueuedActRefused` schema, with `outcome`, `rejection`.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "QueuedActRefused"
    readonly outcome: Outcome.Encoded
    readonly rejection: unknown
  }
}

/**
 * Send one persisted act and attach its disposition to declared command refusals.
 *
 * @category programs
 */
export const attemptQueuedReviewAct = (input: Parameters<typeof sendQueuedReviewAct>[0]) =>
  sendQueuedReviewAct(input).pipe(
    Effect.mapError((rejection) =>
      Match.value(input.act.command).pipe(
        Match.tagsExhaustive({
          DecideRow: () =>
            rowRefused(rejection)
              ? QueuedActRefused.make({ outcome: outcomeOf("Row", rejection), rejection })
              : rejection,
          UndoRowStep: () =>
            rowUndoRefused(rejection)
              ? QueuedActRefused.make({ outcome: outcomeOf("RowUndo", rejection), rejection })
              : rejection,
          DecideGroup: () =>
            groupRefused(rejection)
              ? QueuedActRefused.make({ outcome: outcomeOf("Group", rejection), rejection })
              : rejection,
          UndoGroup: () =>
            groupUndoRefused(rejection)
              ? QueuedActRefused.make({ outcome: outcomeOf("GroupUndo", rejection), rejection })
              : rejection
        })
      )
    )
  )
