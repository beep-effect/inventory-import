/**
 * Send a tab's staged review command with the id it already persisted.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Match from "effect/Match"

import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"

import type { QueuedReviewAct } from "./QueuedReviewAct.schema.ts"

type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

/** Dispatch through the four member commands, preserving the same id across transport retries and reloads. */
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
