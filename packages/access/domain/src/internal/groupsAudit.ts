/**
 * The action and detail recorded for a team or a defined role. The person who did it is the line's actor.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { DefinedRoleName } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "./identity.ts"

/**
 * The action recorded for a team or a defined role
 *
 * @see {@link GroupAction.Encoded} for the action codes stored for teams and defined roles
 * @category models
 */
export const GroupAction = LiteralKit([
  "CreatedTeam",
  "RenamedTeam",
  "DeletedTeam",
  "AddedTeamMember",
  "RemovedTeamMember",
  "GrantedDefinedRole",
  "RevokedDefinedRole"
]).pipe($I.annotate("GroupAction", { description: "The action recorded for a team or a defined role" }))

export type GroupAction = typeof GroupAction.Type
export declare namespace GroupAction {
  /**
   * The action code as the audit line stores it.
   *
   * @see {@link GroupAction} for the schema that recognizes group audit actions
   * @category models
   */
  export type Encoded =
    | "CreatedTeam"
    | "RenamedTeam"
    | "DeletedTeam"
    | "AddedTeamMember"
    | "RemovedTeamMember"
    | "GrantedDefinedRole"
    | "RevokedDefinedRole"
}

/**
 * An audit line for a team or a defined role
 *
 * **Details**
 *
 * What the audit line says, and the {@link ActivityFact} the Activity screen reads.
 *
 * @see {@link GroupRecord.Encoded} for the fields persisted for a group audit entry
 * @category models
 */
export class GroupRecord extends S.Opaque<GroupRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    action: GroupAction.pipe(S.annotateKey({ description: "The action code stored on the line" })),
    detail: S.String.pipe(S.annotateKey({ description: "The English sentence stored with the line" })),
    fact: ActivityFact.pipe(
      S.annotateKey({ description: "The fact the Activity screen says in the reader's language" })
    )
  }).pipe($I.annotate("GroupRecord", { description: "An audit line for a team or a defined role" }))
) {}

export declare namespace GroupRecord {
  /**
   * The audit line as it is stored.
   *
   * @see {@link GroupRecord} for the schema that reads a group audit entry
   * @category models
   */
  export interface Encoded {
    readonly action: GroupAction.Encoded
    readonly detail: string
    readonly fact: ActivityFact.Encoded
  }
}

/**
 * A team or defined-role change the audit records
 *
 * @see {@link GroupChange.Encoded} for the inputs used to describe a team or role change
 * @category models
 */
export const GroupChange = LiteralKit([
  "TeamCreated",
  "TeamRenamed",
  "TeamDeleted",
  "TeamMemberAdded",
  "TeamMemberRemoved",
  "DefinedRoleGranted",
  "DefinedRoleRevoked"
])
  .toTaggedUnion("kind")({
    TeamCreated: { team: DisplayName.pipe(S.annotateKey({ description: "The team that was created" })) },
    TeamRenamed: {
      from: DisplayName.pipe(S.annotateKey({ description: "The team's name before" })),
      to: DisplayName.pipe(S.annotateKey({ description: "The team's name after" }))
    },
    TeamDeleted: { team: DisplayName.pipe(S.annotateKey({ description: "The team that was deleted" })) },
    TeamMemberAdded: {
      name: DisplayName.pipe(S.annotateKey({ description: "Who was added to the team" })),
      team: DisplayName.pipe(S.annotateKey({ description: "The team they joined" }))
    },
    TeamMemberRemoved: {
      name: DisplayName.pipe(S.annotateKey({ description: "Who was removed from the team" })),
      team: DisplayName.pipe(S.annotateKey({ description: "The team they left" }))
    },
    DefinedRoleGranted: {
      name: DisplayName.pipe(S.annotateKey({ description: "Who was granted the defined role" })),
      role: DefinedRoleName.pipe(S.annotateKey({ description: "The defined role they were granted" }))
    },
    DefinedRoleRevoked: {
      name: DisplayName.pipe(S.annotateKey({ description: "Whose defined role was revoked" })),
      role: DefinedRoleName.pipe(S.annotateKey({ description: "The defined role that was revoked" }))
    }
  })
  .pipe($I.annotate("GroupChange", { description: "A team or defined-role change the audit records" }))

export type GroupChange = typeof GroupChange.Type
export declare namespace GroupChange {
  /**
   * The change as plain words before decoding.
   *
   * @see {@link GroupChange} for the schema that interprets the change for the audit log
   * @category models
   */
  export type Encoded =
    | { readonly kind: "TeamCreated"; readonly team: string }
    | { readonly kind: "TeamRenamed"; readonly from: string; readonly to: string }
    | { readonly kind: "TeamDeleted"; readonly team: string }
    | { readonly kind: "TeamMemberAdded"; readonly name: string; readonly team: string }
    | { readonly kind: "TeamMemberRemoved"; readonly name: string; readonly team: string }
    | { readonly kind: "DefinedRoleGranted"; readonly name: string; readonly role: string }
    | { readonly kind: "DefinedRoleRevoked"; readonly name: string; readonly role: string }
}

/**
 * The {@link GroupRecord} gives the stored action, English detail and fact in the words of the Activity catalog.
 *
 * @see {@link GroupChange} for the team and role changes that produce these records
 * @category formatting
 */
export const recordedOf = GroupChange.match({
  TeamCreated: ({ team }) =>
    GroupRecord.make({
      action: "CreatedTeam",
      detail: team,
      fact: ActivityFact.cases.TeamCreated.make({ team })
    }),
  TeamRenamed: ({ from, to }) =>
    GroupRecord.make({
      action: "RenamedTeam",
      detail: `${from} to ${to}`,
      fact: ActivityFact.cases.TeamRenamed.make({ from, to })
    }),
  TeamDeleted: ({ team }) =>
    GroupRecord.make({
      action: "DeletedTeam",
      detail: team,
      fact: ActivityFact.cases.TeamDeleted.make({ team })
    }),
  TeamMemberAdded: ({ name, team }) =>
    GroupRecord.make({
      action: "AddedTeamMember",
      detail: `${name} to ${team}`,
      fact: ActivityFact.cases.TeamMemberAdded.make({ name, team })
    }),
  TeamMemberRemoved: ({ name, team }) =>
    GroupRecord.make({
      action: "RemovedTeamMember",
      detail: `${name} from ${team}`,
      fact: ActivityFact.cases.TeamMemberRemoved.make({ name, team })
    }),
  DefinedRoleGranted: ({ name, role }) =>
    GroupRecord.make({
      action: "GrantedDefinedRole",
      detail: `${name}: ${role}`,
      fact: ActivityFact.cases.DefinedRoleGranted.make({ name, role })
    }),
  DefinedRoleRevoked: ({ name, role }) =>
    GroupRecord.make({
      action: "RevokedDefinedRole",
      detail: `${name}: ${role}`,
      fact: ActivityFact.cases.DefinedRoleRevoked.make({ name, role })
    })
})
