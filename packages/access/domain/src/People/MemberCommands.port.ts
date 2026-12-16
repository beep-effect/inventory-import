/**
 * How the People handlers send an organization's people acts to the access model once it is founded: whether the
 * model holds the organization as founded, the add, the change of a role and the removal as the model's commands, and
 * the organization's people read back once the model's rows have caught up with an act. The one thing not to break:
 * an organization the model does not hold as founded is never sent an act, so each organization has one writer of its
 * people at every commit, today's path or the model.
 *
 * **Details**
 *
 * decision: 2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type * as Query from "@alchemy.run/domain/Query"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type * as AddMember from "./commands/AddMember.command.ts"
import type * as ChangeRole from "./commands/ChangeRole.command.ts"
import type * as RemoveMember from "./commands/RemoveMember.command.ts"

/**
 * The operations provided by {@link MemberCommands}.
 *
 * @category services
 */
export interface MemberCommandsShape {
  /** Whether the access model holds the organization as founded: its people acts then go to the model. */
  readonly founded: (organization: OrganizationId) => Effect.Effect<boolean, StorageUnavailable>
  /** Send {@link AddMember.Command} as the requester and return the commit position. */
  readonly add: (
    command: AddMember.Command
  ) => Effect.Effect<Query.AtLeastInput, AddMember.Refusal | StorageUnavailable>
  /** Send {@link ChangeRole.Command} as the requester and return the commit position. */
  readonly changeRole: (
    command: ChangeRole.Command
  ) => Effect.Effect<Query.AtLeastInput, ChangeRole.Refusal | StorageUnavailable>
  /** Send {@link RemoveMember.Command} as the requester and return the commit position. */
  readonly remove: (
    command: RemoveMember.Command
  ) => Effect.Effect<Query.AtLeastInput, RemoveMember.Refusal | StorageUnavailable>
  /**
   * Read the organization's {@link Person} records once the rows include the acts named by `atLeast`.
   * A `ConsistencyTimeout` after ten seconds leaves those acts committed.
   */
  readonly people: (
    atLeast: Query.AtLeastInput
  ) => Effect.Effect<ReadonlyArray<Person>, ConsistencyTimeout | StorageUnavailable>
}

/**
 * The access model's people acts, as the site's server sends them
 *
 * **Details**
 *
 * The site gives it over the model's two Apis (`AccessServerApi` for `founded` and the add, `AccessMemberApi` for the
 * change of a role, the removal and the list), carrying the request's session, so the model judges the sender
 * itself. A People handler reads it as optional: where none is given (a test of today's path, the directory's
 * handoff), every organization is written as today.
 *
 * **Gotchas**
 *
 * A refusal the model declares comes back typed; anything else (a model that cannot be reached, a session the model
 * refuses) is {@link StorageUnavailable}, as a records store that cannot be reached is today.
 *
 * @see {@link MemberCommandsShape} for the commands and reads available to the site
 * @category services
 */
export class MemberCommands extends Context.Service<MemberCommands, MemberCommandsShape>()($I.id("MemberCommands")) {}
