/**
 * Teams and defined roles over {@link siteStores} and {@link GroupStore}: an admin groups this organization's members,
 * a defined role can only take plugin permissions away from its base, and the same person in another organization is
 * left alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole,
  RenameTeam
} from "@inventory/access-contract/People/Groups.payload"
import {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import type { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import { adminPluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { recentActivity } from "@inventory/access-domain/Activity/Activity.handler"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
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
} from "@inventory/access-domain/People/Groups.handler"
import { OperatorMembership } from "@inventory/access-domain/People/OperatorMembership.port"
import { teamActionAllowed } from "@inventory/access-domain/People/PluginPermission.rules"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { Forbidden } from "@inventory/kernel/AccessError"
import { ActingOperator } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { as, dana, danaAtSupply, elena, marcus, priya, seed, siteStores } from "./support.ts"

const App = Layer.mergeAll(
  Layer.merge(siteStores, GroupStore.memory).pipe(Layer.provideMerge(AccessMemoryRef.seeded(seed))),
  SecureRandom.layerWebCrypto
)

/** What a story may fail with; a flipped step's success is its failure. */
type Failure =
  | Cause.NoSuchElementError
  | DefinedRole
  | DefinedRoleRefused
  | Forbidden
  | GroupNotFound
  | StorageUnavailable
  | Team
  | TeamMemberRefused

describe("team permissions", () => {
  it("follows the stored role when no defined role is held", () => {
    expect(teamActionAllowed({ role: "admin", defined: O.none(), action: "create" })).toBe(true)
    expect(teamActionAllowed({ role: "admin", defined: O.none(), action: "update" })).toBe(true)
    expect(teamActionAllowed({ role: "admin", defined: O.none(), action: "delete" })).toBe(true)
    expect(teamActionAllowed({ role: "editor", defined: O.none(), action: "create" })).toBe(false)
    expect(teamActionAllowed({ role: "editor", defined: O.none(), action: "update" })).toBe(false)
    expect(teamActionAllowed({ role: "editor", defined: O.none(), action: "delete" })).toBe(false)
    expect(teamActionAllowed({ role: "viewer", defined: O.none(), action: "create" })).toBe(false)
    expect(teamActionAllowed({ role: "viewer", defined: O.none(), action: "update" })).toBe(false)
    expect(teamActionAllowed({ role: "viewer", defined: O.none(), action: "delete" })).toBe(false)
  })

  it("takes a team action away from an admin and ignores a permission the base does not have", () => {
    const reduced = Struct.assign(adminPluginPermissions, { team: ["create", "update"] as const })
    expect(teamActionAllowed({ role: "admin", defined: O.some(reduced), action: "delete" })).toBe(false)
    expect(teamActionAllowed({ role: "admin", defined: O.some(reduced), action: "create" })).toBe(true)
    const inflated = Struct.assign(adminPluginPermissions, { team: ["create", "update", "delete"] as const })
    expect(teamActionAllowed({ role: "editor", defined: O.some(inflated), action: "create" })).toBe(false)
  })
})

layer(App)("teams and defined roles", (it) => {
  it.effect(
    "lets an admin group this organization's members and refuses someone from another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof App>> {
      const team = yield* as(dana)(createTeam(CreateTeam.make({ name: DisplayName.make("Floor") })))
      const added = yield* as(dana)(
        addTeamMember({ id: team.id, command: AddTeamMember.make({ memberId: dana.member.id }) })
      )
      expect(added.members).toEqual([dana.member.id])
      const otherOrganization = yield* addTeamMember({
        id: team.id,
        command: AddTeamMember.make({ memberId: elena.member.id })
      }).pipe(as(dana), Effect.flip)
      assertTrue(GroupNotFound.is(otherOrganization))
      const noAccount = yield* addTeamMember({
        id: team.id,
        command: AddTeamMember.make({ memberId: priya.member.id })
      }).pipe(as(dana), Effect.flip)
      assertTrue(TeamMemberRefused.is(noAccount))
    })
  )

  it.effect(
    "records a new team as one audit line that names the admin, their organization and the team",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof App>> {
      yield* as(elena)(createTeam(CreateTeam.make({ name: DisplayName.make("Night shift") })))
      const lines = yield* as(elena)(recentActivity())
      expect(
        A.map(lines, ({ action, actorId, actorName, detail, organizationId }) => ({
          action,
          actorId,
          actorName,
          detail,
          organizationId
        }))
      ).toEqual([
        {
          action: "CreatedTeam",
          actorId: elena.member.id,
          actorName: elena.member.name,
          detail: "Night shift",
          organizationId: elena.member.organizationId
        }
      ])
    })
  )

  it.effect(
    "refuses an editor creating a team",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof App>> {
      const failure = yield* createTeam(CreateTeam.make({ name: DisplayName.make("Nope") })).pipe(
        as(marcus),
        Effect.flip
      )
      assertTrue(Forbidden.is(failure))
    })
  )

  it.effect(
    "keeps a defined role under its base and leaves the same person in another organization alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof App>> {
      const beyond = yield* defineRole(
        DefineRole.make({
          name: "floor-lead",
          base: "editor",
          permissions: adminPluginPermissions
        })
      ).pipe(as(dana), Effect.flip)
      assertTrue(DefinedRoleRefused.is(beyond))
      yield* as(dana)(
        defineRole(
          DefineRole.make({
            name: "floor-lead",
            base: "admin",
            permissions: Struct.assign(adminPluginPermissions, { team: ["create", "update"] as const })
          })
        )
      )
      const grant = yield* as(dana)(grantRole(GrantDefinedRole.make({ memberId: dana.member.id, name: "floor-lead" })))
      expect(grant).toMatchObject({ memberId: dana.member.id, name: "floor-lead" })
      const directory = yield* MemberDirectory
      const still = yield* directory.stillIn(dana.member).pipe(Effect.flatMap(Effect.fromOption))
      expect(still.role).toBe("admin")
      const here = yield* as(dana)(listGrants())
      const there = yield* as(danaAtSupply)(listGrants())
      expect(here).toEqual([grant])
      expect(there).toEqual([])
      yield* revokeRole(dana.member.id).pipe(as(dana))
      const grants = yield* listGrants().pipe(as(dana))
      expect(grants).toEqual([])
      const after = yield* directory.stillIn(dana.member).pipe(Effect.flatMap(Effect.fromOption))
      expect(after.role).toBe("admin")
    })
  )
})

layer(App)("operator refusals on teams and defined roles", (it) => {
  it.effect(
    "refuses named operators and impersonating operators from changing teams or defined roles while reads stay open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof App>> {
      const team = yield* as(dana)(createTeam(CreateTeam.make({ name: DisplayName.make("Floor") })))
      yield* as(dana)(addTeamMember({ id: team.id, command: AddTeamMember.make({ memberId: dana.member.id }) }))
      yield* as(dana)(
        defineRole(
          DefineRole.make({
            name: "floor-lead",
            base: "admin",
            permissions: Struct.assign(adminPluginPermissions, { team: ["create", "update"] as const })
          })
        )
      )
      yield* as(dana)(grantRole(GrantDefinedRole.make({ memberId: dana.member.id, name: "floor-lead" })))

      const sentence =
        "An operator cannot change memberships in Example Works (test). Ask another admin of Example Works (test) to make the change."
      const refusalReason = (outcome: Result.Result<unknown, unknown>) =>
        Result.match(outcome, {
          onFailure: (error) => (Forbidden.is(error) ? error.reason : ""),
          onSuccess: () => ""
        })

      const writes: ReadonlyArray<Effect.Effect<unknown, Failure, Layer.Success<typeof App>>> = [
        as(dana)(createTeam(CreateTeam.make({ name: DisplayName.make("Blocked") }))),
        as(dana)(renameTeam({ id: team.id, command: RenameTeam.make({ name: DisplayName.make("Blocked") }) })),
        as(dana)(deleteTeam(team.id)),
        as(dana)(addTeamMember({ id: team.id, command: AddTeamMember.make({ memberId: marcus.member.id }) })),
        as(dana)(removeTeamMember({ id: team.id, member: dana.member.id })),
        as(dana)(defineRole(DefineRole.make({ name: "blocked", base: "editor", permissions: adminPluginPermissions }))),
        as(dana)(grantRole(GrantDefinedRole.make({ memberId: dana.member.id, name: "floor-lead" }))),
        as(dana)(revokeRole(dana.member.id))
      ]

      const checkRefused = Effect.fnUntraced(function* (
        provide: (
          effect: Effect.Effect<unknown, Failure, Layer.Success<typeof App>>
        ) => Effect.Effect<Result.Result<unknown, Failure>, never, Layer.Success<typeof App>>
      ): Effect.fn.Return<void, never, Layer.Success<typeof App>> {
        for (const write of writes) {
          const outcome = yield* provide(write)
          expect(refusalReason(outcome)).toBe(sentence)
        }
      })

      const actingName = DisplayName.make("Casey Operator")
      yield* checkRefused((effect) =>
        effect.pipe(Effect.provideService(OperatorMembership, { held: true }), Effect.result)
      )
      yield* checkRefused((effect) =>
        effect.pipe(Effect.provideService(ActingOperator, { name: actingName }), Effect.result)
      )

      const readTeams = yield* listTeams().pipe(as(dana), Effect.provideService(ActingOperator, { name: actingName }))
      const readRoles = yield* listRoles().pipe(as(dana), Effect.provideService(ActingOperator, { name: actingName }))
      const readGrants = yield* listGrants().pipe(as(dana), Effect.provideService(ActingOperator, { name: actingName }))
      expect(A.length(readTeams)).toBe(1)
      expect(A.length(readRoles)).toBe(1)
      expect(A.length(readGrants)).toBe(1)
    })
  )
})
