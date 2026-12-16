/**
 * Keep reviewed versions and the final withdrawal without pending claims or notes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { englishCorrection } from "@inventory/knowledge-contract/Correction.catalog"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { reviewer } from "./Reading.rules.ts"
import { isSelfAccepted } from "./Separation.rules.ts"
import { WorkItem } from "./WorkItem.aggregate.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import * as PublicationVersionPublished from "./events/PublicationVersionPublished.event.ts"
import * as PublicationWithdrawn from "./events/PublicationWithdrawn.event.ts"
import { Version } from "./values/Version.value.ts"
import { Withdrawal } from "./values/Withdrawal.value.ts"

/**
 * Reviewed versions and withdrawal of one step.
 *
 * @category models
 */
export class GetWorkItemVersions extends Domain.View(
  "GetWorkItemVersions",
  {
    from: [WorkItem],
    key: WorkItem,
    middleware: [Session],
    rejects: [NotPermitted],
    state: S.Struct({
      organizationId: OrganizationId.annotateKey({ description: "Owner of the publication." }).pipe(
        S.OptionFromOptionalKey
      ),
      versions: S.Array(
        S.Struct({
          version: Version.annotateKey({ description: "Publication and both dates." }),
          refuted: S.String.annotateKey({ description: "Revision that refuted the claim." }),
          correction: S.String.annotateKey({ description: "Correction wording." }),
          acceptance: S.String.annotateKey({ description: "Self-acceptance mark." })
        }).annotateKey({ description: "One annotated publication." })
      ).annotateKey({
        description: "Publications in revision order."
      }),
      withdrawal: Withdrawal.annotateKey({ description: "Final ruling." }).pipe(S.OptionFromOptionalKey)
    }),
    initial: { organizationId: O.none(), versions: [], withdrawal: O.none() },
    events: [PublicationVersionPublished.Event, PublicationWithdrawn.Event],
    evolve: {
      PublicationVersionPublished: (state, event, ctx) => {
        const last = A.last(state.versions)
        const recordedAt = O.match(last, {
          onNone: () => ctx.envelope.at,
          onSome: (prior) => DateTime.max(prior.version.recordedAt, ctx.envelope.at)
        })
        const version = Version.make(Struct.assign(event.version, { recordedAt }))
        const prior = A.map(state.versions, (row) =>
          O.exists(version.correction, (c) => Correction.guards.Refuted(c) && c.refutes === row.version.revision)
            ? { ...row, refuted: `Refuted by v${version.revision}` }
            : row
        )
        const correction = O.match(version.correction, {
          onNone: () => "Initial publication",
          onSome: (c) =>
            Correction.match(c, {
              Changed: () => englishCorrection("Changed"),
              Refuted: () => englishCorrection("Refuted")
            })
        })
        return {
          ...state,
          organizationId: O.some(event.organizationId),
          versions: A.append(prior, {
            version,
            refuted: "",
            correction,
            acceptance: isSelfAccepted(version) ? "Self-accepted" : ""
          })
        }
      },
      PublicationWithdrawn: (state, event, ctx) => ({
        ...state,
        withdrawal: O.some(Withdrawal.make(Struct.assign(event.withdrawal, { at: ctx.envelope.at })))
      })
    }
  },
  $I.named("GetWorkItemVersions", { description: "Reviewed versions and withdrawal of one step." })
) {}

/**
 * Validate every history read against the publication's organization.
 *
 * @category layers
 */
export const GetWorkItemVersionsLive = GetWorkItemVersions.toLayer(
  Effect.succeed(
    Effect.fn("GetWorkItemVersions.validate")(function* (_request, state): Effect.fn.Return<
      void,
      NotPermitted,
      CurrentActor
    > {
      const actor = yield* reviewer
      const owner = O.flatMap(O.fromNullOr(state), (s) => s.organizationId)
      if (!O.contains(owner, actor.organizationId)) return yield* NotPermitted.make({})
    })
  )
)
