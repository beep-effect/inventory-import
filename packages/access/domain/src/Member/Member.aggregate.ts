/**
 * One member of an organization as its own instance, keyed `<organizationId>/<memberId>`: their account and role
 * while they are in, and their ids once removed. It decides nothing alone: `Founding`, `AddingMember`, `ChangingRole`
 * and `RemovingMember` record its events beside the organization's. The one thing not to break: a member holds ids
 * and a role only, never a name or an email.
 *
 * **Details**
 *
 * Verify reads the code of the files listed here, not only their types: the `.event.ts` evolves, the `.transition.ts`
 * rules and the `.state.ts` cases. The state is the union itself, not a suspended one, because the prover reads the
 * state's schema as it is written.
 *
 * Each event updates {@link MemberState.State}. It records the account and role held during membership and the IDs
 * retained after removal.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import * as MemberState from "./Member.state.ts"
import { AMemberKeepsItsOrganizationAndAccount } from "./Member.transition.ts"
import * as MemberJoined from "./events/MemberJoined.event.ts"
import * as MemberRemoved from "./events/MemberRemoved.event.ts"
import * as RoleChanged from "./events/RoleChanged.event.ts"

/**
 * One member of an organization: never joined, in with a role, or removed
 *
 * **Details**
 *
 * The three cases of {@link MemberState.State} track membership. The member has no command of its own, so the
 * decisions that record events determine who may change it.
 *
 * @category models
 */
export class Member extends Domain.Aggregate(
  "Member",
  {
    id: S.String,
    state: MemberState.State,
    initial: MemberState.Absent.make({}),
    transitions: { AMemberKeepsItsOrganizationAndAccount },
    events: [MemberJoined.Event, RoleChanged.Event, MemberRemoved.Event],
    evolve: {
      MemberJoined: MemberJoined.evolve,
      RoleChanged: RoleChanged.evolve,
      MemberRemoved: MemberRemoved.evolve
    }
  },
  $I.named("Member", { description: "One member of an organization: never joined, in with a role, or removed" })
) {}
