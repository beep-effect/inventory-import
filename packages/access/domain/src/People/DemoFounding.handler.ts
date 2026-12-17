/**
 * The founding authority for a workspace named by a completed demo claim.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentOperator, Operator } from "../Actor/Operator.context.ts"
import { Member } from "../Member/Member.aggregate.ts"
import * as MemberState from "../Member/Member.state.ts"
import { Organization } from "../Organization/Organization.aggregate.ts"
import { OrganizationRecord } from "../Organization/OrganizationRecord.view.ts"
import * as OrganizationFounded from "../Organization/events/OrganizationFounded.event.ts"
import type { DemoClaimsShape } from "../Session/DemoInvitations.port.ts"
import { DemoEntryRefused } from "../Session/DemoInvitations.port.ts"
import { DemoGrant } from "../Session/values/DemoGrant.value.ts"
import { Founding } from "./Founding.decision.ts"
import { MemberRows } from "./MemberRows.projection.ts"
import * as FoundOrganization from "./commands/FoundOrganization.command.ts"

/**
 * Checks the supplied {@link DemoGrant} against the completed claim read through {@link DemoClaimsShape}.
 * For a matching claim, {@link DemoGrant.workspace} identifies the workspace and the recorded issuer acts
 * as {@link CurrentOperator} when the handler sends the command to {@link Founding}.
 *
 * @category constructors
 */
export const demoFoundingOn = ({
  claims,
  sessions
}: {
  readonly claims: DemoClaimsShape
  readonly sessions: SessionLookupShape
}) =>
  Effect.fn("DemoFounding.found")(function* (
    asked: DemoGrant
  ): Effect.fn.Return<
    void,
    DemoEntryRefused | StorageUnavailable,
    | Effect.Services<typeof Founding>
    | Effect.Services<typeof Member>
    | Effect.Services<typeof OrganizationRecord>
    | Effect.Services<ReturnType<typeof MemberRows.caughtUp>>
  > {
    const completed = yield* claims.grant(asked.invitationId)
    const verified = completed.pipe(O.filter((recorded) => DemoGrant.equals(recorded, asked)))
    if (O.isNone(verified)) return yield* DemoEntryRefused.make({})
    const grant = verified.value

    const workspace = DemoGrant.workspace(grant)
    const founding = yield* Founding
    // The decision attributes this write to the recorded issuer. No session or request headers take part.
    const receipt = yield* founding
      .send(FoundOrganization.Command.make(workspace), { commandId: `demo-invitation/${grant.invitationId}` })
      .pipe(
        Effect.provideService(CurrentOperator, Operator.make({ userId: grant.issuerId })),
        Effect.mapError(() => DemoEntryRefused.make({}))
      )
    const attributedToIssuer = A.some(
      receipt.events,
      (event) =>
        OrganizationFounded.Event.is(event) &&
        event.by === grant.issuerId &&
        event.founder === workspace.memberId &&
        event.account === workspace.userId
    )
    if (!attributedToIssuer) return yield* DemoEntryRefused.make({})

    const organization = Organization.ref(workspace.organizationId)
    const commit = A.findFirst(
      receipt.commits,
      ({ stream }) => stream === `${organization.aggregate}/${organization.id}`
    )
    if (O.isNone(commit)) return yield* DemoEntryRefused.make({})

    // A retry gets the original receipt. Wait for both the session roster and the view that routes people writes.
    const record = yield* OrganizationRecord
    yield* Effect.all([MemberRows.caughtUp(commit.value), record.get(organization, { atLeast: commit.value })], {
      concurrency: "unbounded",
      discard: true
    }).pipe(Effect.mapError(() => StorageUnavailable.make({ during: "Read" })))

    const visible = yield* sessions.memberNow({ id: workspace.memberId, organizationId: workspace.organizationId })
    if (O.isNone(visible)) return yield* DemoEntryRefused.make({})

    // The roster can still have the old row while a removal is being projected.
    // The original receipt says nothing about membership changes after founding.
    const members = yield* Member
    const current = yield* members.get(Member.ref(`${workspace.organizationId}/${workspace.memberId}`))
    if (!MemberState.guards.In(current) || current.userId !== grant.userId) {
      return yield* DemoEntryRefused.make({})
    }
  })
