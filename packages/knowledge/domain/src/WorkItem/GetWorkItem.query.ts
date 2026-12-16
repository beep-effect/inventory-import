/**
 * The published answer for one step at both cutoffs.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { answerAt } from "./AsOf.rules.ts"
import { WorkItem } from "./WorkItem.aggregate.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import { Proposal } from "./values/Proposal.value.ts"

/**
 * The published answer for one step at both cutoffs.
 *
 * @category models
 */
export class GetWorkItem extends Domain.Query(
  "GetWorkItem",
  {
    input: {
      item: Proposal.fields.item,
      validAt: S.DateTimeUtcFromString.annotateKey({ description: "Effective time." }),
      knownAt: S.DateTimeUtcFromString.annotateKey({ description: "Knowledge cutoff." })
    },
    success: WorkItemAnswer,
    middleware: [Session],
    rejects: [NotPermitted]
  },
  $I.named("GetWorkItem", { description: "The published answer for one step at both cutoffs." })
) {}

/**
 * Serve GetWorkItem under the authenticated session.
 *
 * @category layers
 */
export const GetWorkItemLive = GetWorkItem.toLayer(
  Effect.gen(function* () {
    const items = yield* WorkItem
    return Effect.fn("GetWorkItem.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof GetWorkItem>,
      NotPermitted,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const ref = WorkItem.ref(`${actor.organizationId}/${input.item}`)
      const state = yield* items.get(ref)
      return answerAt(state, input.validAt, input.knownAt)
    })
  })
)
