/**
 * Every handler of the access context, registered through {@link handlersOf}: this is where a handler that reaches
 * past the ports stops compiling. The host calls them from here.
 *
 * @packageDocumentation
 */

import { handlersOf } from "./Access.ports.ts"
import { activityCount, recentActivity } from "./Activity/Activity.handler.ts"
import {
  addTeamMember,
  createTeam,
  defineRole,
  deleteTeam,
  grantRole,
  listGrants,
  listRoles,
  listTeams,
  removeTeamMember,
  renameTeam,
  revokeRole
} from "./People/Groups.handler.ts"
import {
  addPerson,
  addStoredAccount,
  changeRole,
  changeStoredRole,
  listPeople,
  removePerson,
  removeStoredPerson
} from "./People/People.handler.ts"
import { actorOf, membersOfActor, sessionState } from "./Session/Session.handler.ts"

/**
 * The access context's handlers, registered by name through {@link handlersOf}.
 *
 * @category constants
 */
export const accessHandlers = handlersOf({
  listPeople,
  addPerson,
  addStoredAccount,
  changeRole,
  changeStoredRole,
  removePerson,
  removeStoredPerson,
  listTeams,
  createTeam,
  renameTeam,
  deleteTeam,
  addTeamMember,
  removeTeamMember,
  listRoles,
  defineRole,
  listGrants,
  grantRole,
  revokeRole,
  actorOf,
  sessionState,
  membersOfActor,
  recentActivity,
  activityCount
})
