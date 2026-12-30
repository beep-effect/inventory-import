/**
 * The app adds three groups to its `Api`. {@link IdentityApi} identifies the caller, {@link PeopleApi} manages
 * the people in their organization, and {@link ActivityApi} exposes its audit trail.
 * The handlers live in `@inventory/access-host`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as OpenApi from "effect/http-api/OpenApi"

import { Shipped } from "@beep/locale/LocaleTag"

import { Forbidden } from "@inventory/kernel/AccessError"
import { Identity } from "@inventory/kernel/Identity"
import { MemberId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { AuditTrail } from "./Activity/AuditTrail.read.ts"
import { AddTeamMember, CreateTeam, DefineRole, GrantDefinedRole, RenameTeam } from "./People/Groups.payload.ts"
import { DefinedRoleRefused, GroupNotFound, TeamMemberRefused } from "./People/Groups.rejection.ts"
import { DirectoryChangeRefused } from "./People/HeldDirectoryChange.rejection.ts"
import { OrganizationSetUp } from "./People/OrganizationSetUp.read.ts"
import { AddPerson, AddPersonOutcome, ChangeRole } from "./People/People.payload.ts"
import { LastAdmin, OrganizationNotSetUp, PersonNotFound } from "./People/People.rejection.ts"
import { DefinedRole, DefinedRoleGrant } from "./People/values/DefinedRole.value.ts"
import { HeldDirectoryChange, HeldDirectoryKey } from "./People/values/HeldDirectoryChange.value.ts"
import { ListBehind } from "./People/values/ListBehind.value.ts"
import { Person } from "./People/values/Person.value.ts"
import { Team, TeamId } from "./People/values/Team.value.ts"
import { SessionState } from "./Session/SessionState.read.ts"

/**
 * The test implementation of {@link Identity} reads this header. The Worker ignores it and identifies the actor
 * from the session cookie alone.
 *
 * @category constants
 */
export const actingAsHeader = "x-acting-as"

/**
 * The page sends its member as `memberId/organizationId` with each API request. All tabs share one session
 * cookie, so signing in, signing out or switching organizations in another tab can change the active member.
 * If the header and session disagree, {@link Identity} returns `NotSignedIn` before any read or write.
 * This keeps a stale page from acting as another member or receiving their data. Requests without the header
 * use the session's member.
 *
 * @category constants
 */
export const pageMemberHeader = "x-page-member"

/**
 * The session endpoint returns {@link SessionState} even when nobody is signed in. Routes protected by
 * {@link Identity} expose the caller's {@link Member} record and the people in their organization.
 *
 * @category models
 */
// literal-case: HttpApi accessor name
export class IdentityApi extends HttpApiGroup.make("identity")
  .add(
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("session", "/session", { success: SessionState, error: StorageUnavailable })
      .annotate(OpenApi.Summary, "Who is signed in, as which member, and what the sign-in page offers")
      .annotate(
        OpenApi.Description,
        "Open: it answers for nobody too, so the page can show sign-in without a failed request. Always 200; `status` says whether nobody is signed in, someone is signed in but in no organization, or a member is ready to act."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.put("setLanguage", "/language", { payload: Shipped, error: StorageUnavailable })
      .middleware(Identity)
      .annotate(OpenApi.Summary, "Save the signed-in person's language"),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("members", "/members", {
      success: S.Array(
        S.suspend(() => Member).annotateKey({ description: "One member of the caller's organization" })
      ).annotate({ description: "Every member of the caller's organization" }),
      error: StorageUnavailable
    })
      .middleware(Identity)
      .annotate(OpenApi.Summary, "The people in the actor's organization")
      .annotate(OpenApi.Description, "Every member of the caller's organization. Any member may read it."),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("me", "/me", { success: Member, error: StorageUnavailable })
      .middleware(Identity)
      .annotate(OpenApi.Summary, "The member this request acts as")
      .annotate(
        OpenApi.Description,
        "The member the session acts as in its active organization: the same value `session` answers as `actor`."
      )
  )
  .prefix("/identity")
  .annotate(OpenApi.Title, "Identity")
  .annotate(OpenApi.Description, "Who the caller is. Identity comes only from here, never from a payload.") {}

const memberId = {
  memberId: MemberId.pipe(
    S.annotateKey({
      description: "The member's id, as `people.list` gives it (`memberId`)",
      examples: [MemberId.make("mem_marcus")]
    })
  )
}

const teamId = {
  teamId: TeamId.pipe(
    S.annotateKey({
      description: "The team's id, as `people.listTeams` gives it",
      examples: [TeamId.make("team_floor")]
    })
  )
}

/**
 * Every member can read the list of {@link Person} records. Only admins can submit {@link AddPerson} or
 * {@link ChangeRole} or remove a member. Other members receive {@link Forbidden} for these writes.
 * Adding someone looks up the email they signed up with and sends no email.
 *
 * @category models
 */
// literal-case: HttpApi accessor name
export class PeopleApi extends HttpApiGroup.make("people")
  .add(
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("list", "/", {
      success: S.Array(
        S.suspend(() => Person).annotateKey({ description: "One person on the organization's People page" })
      ).annotate({ description: "Every member of the caller's organization" }),
      error: StorageUnavailable
    })
      .annotate(OpenApi.Summary, "List the people of the caller's organization")
      .annotate(
        OpenApi.Description,
        "Who is in the caller's organization, with each person's role. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("setUp", "/set-up", {
      success: OrganizationSetUp,
      error: StorageUnavailable
    })
      .annotate(OpenApi.Summary, "Whether the caller's organization is set up")
      .annotate(
        OpenApi.Description,
        "Until an operator has set up the organization its people can be read and not changed: adding a person, changing a role and removing a person are refused. Any member may read it."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("add", "/", {
      payload: AddPerson,
      success: [ListBehind, AddPersonOutcome],
      error: [Forbidden, OrganizationNotSetUp, StorageUnavailable]
    })
      .annotate(OpenApi.Summary, "Add a person who has signed up, with a role")
      .annotate(
        OpenApi.Description,
        "Adds a person by the email they signed up with; no email is sent. Answers 200 either way: the person added (or already there with that role), or why not (`AddPersonProblem`: nobody signed up with that email, or they are already a member with another role). An add recorded before the list showed it answers 202 `ListBehind`, with the person and a sentence saying the list follows. Refused with 409 `OrganizationNotSetUp` until an operator has set up the organization. Needs the admin role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.post("setRole", "/:memberId/role", {
      params: memberId,
      payload: ChangeRole,
      success: [ListBehind, Person],
      error: [Forbidden, PersonNotFound, LastAdmin, OrganizationNotSetUp, StorageUnavailable]
    })
      .annotate(OpenApi.Summary, "Change a person's role")
      .annotate(
        OpenApi.Description,
        "Changes a member's role. Refused with 409 `LastAdmin` when it would leave the organization with no admin, and with 409 `OrganizationNotSetUp` until an operator has set up the organization. A change recorded before the list showed it answers 202 `ListBehind`. Needs the admin role."
      ),
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.delete("remove", "/:memberId", {
      params: memberId,
      success: [ListBehind, HttpApiSchema.NoContent],
      error: [Forbidden, PersonNotFound, LastAdmin, OrganizationNotSetUp, StorageUnavailable]
    })
      .annotate(OpenApi.Summary, "Remove a person from the organization")
      .annotate(
        OpenApi.Description,
        "Removes a member from the organization and answers 204 with no body. Refused with 409 `LastAdmin` when it would leave the organization with no admin, and with 409 `OrganizationNotSetUp` until an operator has set up the organization. A removal recorded before the list showed it answers 202 `ListBehind`. Needs the admin role."
      ),
    HttpApiEndpoint.get("directoryChanges", "/directory-changes", {
      success: S.Array(HeldDirectoryChange.annotateKey({ description: "One held change" })).annotate({
        description: "Directory changes awaiting an admin in this organization"
      }),
      error: StorageUnavailable
    })
      .annotate(OpenApi.Summary, "List held directory changes")
      .annotate(
        OpenApi.Description,
        "The directory changes held for an admin to confirm or dismiss. Anyone who is not an admin reads an empty list."
      ),
    HttpApiEndpoint.post("confirmDirectoryChange", "/directory-changes/confirm", {
      payload: HeldDirectoryKey,
      success: HttpApiSchema.NoContent,
      error: [DirectoryChangeRefused, Forbidden, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Confirm a held directory change as the current admin"),
    HttpApiEndpoint.post("dismissDirectoryChange", "/directory-changes/dismiss", {
      payload: HeldDirectoryKey,
      success: HttpApiSchema.NoContent,
      error: [DirectoryChangeRefused, Forbidden, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Dismiss a held directory change"),
    HttpApiEndpoint.get("listTeams", "/teams", {
      success: S.Array(Team).annotate({ description: "The organization's teams" }),
      error: StorageUnavailable
    }).annotate(OpenApi.Summary, "List this organization's teams"),
    HttpApiEndpoint.post("createTeam", "/teams", {
      payload: CreateTeam,
      success: Team,
      error: [Forbidden, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Create a team. Needs the admin role."),
    HttpApiEndpoint.post("renameTeam", "/teams/:teamId", {
      params: teamId,
      payload: RenameTeam,
      success: Team,
      error: [Forbidden, GroupNotFound, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Rename a team. Needs the admin role."),
    HttpApiEndpoint.delete("deleteTeam", "/teams/:teamId", {
      params: teamId,
      success: HttpApiSchema.NoContent,
      error: [Forbidden, GroupNotFound, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Delete a team. Needs the admin role."),
    HttpApiEndpoint.post("addTeamMember", "/teams/:teamId/members", {
      params: teamId,
      payload: AddTeamMember,
      success: Team,
      error: [Forbidden, GroupNotFound, TeamMemberRefused, StorageUnavailable]
    }).annotate(
      OpenApi.Summary,
      "Add a member of this organization to a team. A member of another organization is refused."
    ),
    HttpApiEndpoint.delete("removeTeamMember", "/teams/:teamId/members/:memberId", {
      params: { ...teamId, ...memberId },
      success: Team,
      error: [Forbidden, GroupNotFound, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Remove a member from a team. Needs the admin role."),
    HttpApiEndpoint.get("listRoles", "/roles", {
      success: S.Array(DefinedRole).annotate({ description: "The organization's defined roles" }),
      error: StorageUnavailable
    }).annotate(OpenApi.Summary, "List roles an admin defined for this organization"),
    HttpApiEndpoint.post("defineRole", "/roles", {
      payload: DefineRole,
      success: DefinedRole,
      error: [Forbidden, DefinedRoleRefused, StorageUnavailable]
    }).annotate(
      OpenApi.Summary,
      "Define a role under admin, editor or viewer. It can only keep permissions that base already has."
    ),
    HttpApiEndpoint.get("listGrants", "/roles/grants", {
      success: S.Array(DefinedRoleGrant).annotate({ description: "Who holds a defined role here" }),
      error: StorageUnavailable
    }).annotate(OpenApi.Summary, "Who holds a defined role in this organization"),
    HttpApiEndpoint.post("grantRole", "/roles/grants", {
      payload: GrantDefinedRole,
      success: DefinedRoleGrant,
      error: [Forbidden, GroupNotFound, DefinedRoleRefused, StorageUnavailable]
    }).annotate(
      OpenApi.Summary,
      "Grant a defined role. The stored role stays the base. Another organization is unchanged."
    ),
    HttpApiEndpoint.delete("revokeRole", "/roles/grants/:memberId", {
      params: memberId,
      success: HttpApiSchema.NoContent,
      error: [Forbidden, GroupNotFound, StorageUnavailable]
    }).annotate(OpenApi.Summary, "Revoke a defined role. The stored admin, editor or viewer role stays.")
  )
  .middleware(Identity)
  .prefix("/people")
  .annotate(OpenApi.Title, "People")
  .annotate(
    OpenApi.Description,
    "Who is in the organization. Every member can read the list; adding a person, changing a role and removing a member need the admin role. A person is added by the email they signed up with: no email is sent."
  ) {}

/**
 * The organization's {@link AuditTrail} shows who did what, newest first. It is written only by the
 * things it records (an upload, an import, a take-back, a change of role), never by a request of its own: most in
 * the write they record, and an import's confirm by the catalog's record of it once its items are written.
 *
 * @category models
 */
// literal-case: HttpApi accessor name
export class ActivityApi extends HttpApiGroup.make("activity")
  .add(
    // literal-case: HttpApi accessor name
    HttpApiEndpoint.get("recent", "/", {
      success: AuditTrail,
      error: StorageUnavailable
    })
      .annotate(OpenApi.Summary, "The organization's audit trail, newest first")
      .annotate(
        OpenApi.Description,
        "Who did what in the caller's organization, newest first. A line is written only by the thing it records (an upload, an import, a take-back, an edit, a change of role); no request writes one of its own. Most are written with the change they record; an import's confirm is written by the catalog once its items are stored. Any member may read it."
      )
  )
  .middleware(Identity)
  .prefix("/activity")
  .annotate(OpenApi.Title, "Activity")
  .annotate(
    OpenApi.Description,
    "The audit trail of the caller's organization: who did what, newest first. It is written only by the things it records, never by a request of its own."
  ) {}
