/**
 * The People handlers use {@link MemberCommands} to add members, change roles and remove members through
 * the access model. They can then wait for the projected rows to reflect a command before reading the people list.
 *
 * **Details**
 *
 * Each organization has one writer. If the membership store has already recorded a projection,
 * `peopleFounded` selects the model. Otherwise it calls `founded` on {@link MemberCommandsShape}
 * to check whether the model has founded the organization.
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
 * One command sent to the access model, with the id that makes a resend the same act when the sender names one.
 *
 * @category models
 */
export interface Sent<Command> {
  readonly command: Command
  /** The id the model keeps the act under: a resend under it answers the first commit instead of acting again. */
  readonly commandId?: string
}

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
    sent: Sent<AddMember.Command>
  ) => Effect.Effect<Query.AtLeastInput, AddMember.Refusal | StorageUnavailable>
  /** Send {@link ChangeRole.Command} as the requester and return the commit position. */
  readonly changeRole: (
    sent: Sent<ChangeRole.Command>
  ) => Effect.Effect<Query.AtLeastInput, ChangeRole.Refusal | StorageUnavailable>
  /** Send {@link RemoveMember.Command} as the requester and return the commit position. */
  readonly remove: (
    sent: Sent<RemoveMember.Command>
  ) => Effect.Effect<Query.AtLeastInput, RemoveMember.Refusal | StorageUnavailable>
  /**
   * Read the organization's {@link Person} records once the rows include the acts named by `atLeast`.
   * A {@link ConsistencyTimeout} after ten seconds leaves those acts committed.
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
 * itself. A People handler reads it as optional: where none is given (a test of today's path), every organization is written as today.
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
