/**
 * Teams and defined roles over the in-memory twins: an admin groups this organization's members, a defined role can
 * only take plugin permissions away from its base, and the same person in another organization is left alone.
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
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole
} from "@inventory/access-contract/People/Groups.payload"
import {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import type { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import { adminPluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import { recentActivity } from "@inventory/access-domain/Activity/Activity.handler"
import {
  addTeamMember,
  createTeam,
  defineRole,
  deleteTeam,
  grantRole,
  listGrants,
  revokeRole
} from "@inventory/access-domain/People/Groups.handler"
import { teamActionAllowed } from "@inventory/access-domain/People/PluginPermission.rules"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { Forbidden } from "@inventory/kernel/AccessError"
import { ActingOperator } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { as, dana, danaAtSupply, elena, marcus, priya, seed } from "./support.ts"

const App = Layer.mergeAll(accessMemory(seed), SecureRandom.layerWebCrypto)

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

  it.effect(
    "records the acting operator on team audit lines when signed in as an admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof App>> {
      const actingOperator = DisplayName.make("Casey Operator")
      const team = yield* createTeam(CreateTeam.make({ name: DisplayName.make("Floor") })).pipe(
        as(dana),
        Effect.provideService(ActingOperator, { name: actingOperator })
      )
      yield* deleteTeam(team.id).pipe(as(dana), Effect.provideService(ActingOperator, { name: actingOperator }))
      const audit = yield* recentActivity().pipe(as(dana))
      expect(A.take(audit, 2)).toEqual([
        expect.objectContaining({
          action: "DeletedTeam",
          actorId: dana.member.id,
          actorName: dana.member.name,
          operator: O.some(actingOperator)
        }),
        expect.objectContaining({
          action: "CreatedTeam",
          actorId: dana.member.id,
          actorName: dana.member.name,
          operator: O.some(actingOperator)
        })
      ])
    })
  )
})
