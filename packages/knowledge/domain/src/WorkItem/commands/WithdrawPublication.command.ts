/**
 * Withdraw the publication at the reviewed revision.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { authorize, nextHead } from "../Ruling.rules.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import type { WorkItemState } from "../WorkItem.state.ts"
import { WorkItemStatus } from "../WorkItem.state.ts"
import * as PublicationWithdrawn from "../events/PublicationWithdrawn.event.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { Ruler } from "../values/Ruler.value.ts"
import { Withdrawal } from "../values/Withdrawal.value.ts"

/**
 * Withdraw the publication at the reviewed revision.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "WithdrawPublication",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
      item: Proposal.fields.item,
      head: Proposal.fields.head,
      ruler: Ruler.annotateKey({ description: "Administrator signing this decision." }),
      openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." })
    },
    events: [PublicationWithdrawn.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.WorkItemWithdrawn,
      Rejection.HeadMoved,
      Rejection.NotSigned,
      Rejection.NothingPublished
    ],
    reply: { head: Revision.annotateKey({ description: "Head after the decision." }) }
  },
  $I.named("WithdrawPublication", { description: "Withdraw the publication at the reviewed revision." })
) {}

/**
 * Close the signed publication at the current revision.
 *
 * @category combinators
 */
export const decide = Effect.fn("WorkItem.WithdrawPublication")(function* ({
  state,
  cmd,
  ctx
}: {
  readonly state: WorkItemState
  readonly cmd: Command
  readonly ctx: { readonly commandId: string; readonly now: DateTime.Utc }
}): Effect.fn.Return<
  ReadonlyArray<PublicationWithdrawn.Event>,
  InstanceType<(typeof Command.rejects)[number]>,
  CurrentActor
> {
  const keyId = yield* authorize({ state, cmd, commandId: ctx.commandId, ruling: "Withdraw" })
  if (state.status === WorkItemStatus.Enum.Unpublished) return yield* Rejection.NothingPublished.make({})
  if (state.head !== cmd.head) return yield* Rejection.HeadMoved.make({})
  const withdrawal = Withdrawal.make({
    revision: nextHead(state),
    at: ctx.now,
    ruledBy: cmd.ruler.memberId,
    signedWith: keyId,
    openedAt: cmd.openedAt
  })
  return [PublicationWithdrawn.Event.make({ withdrawal })]
})
