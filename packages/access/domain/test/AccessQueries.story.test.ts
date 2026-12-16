/**
 * The access model's two queries as stories on the model in memory: {@link People} lists the people of the reader's
 * own organization who are in, from the rows `MemberRows` wrote, and {@link AuditTrail} its people lines, newest
 * first, a change of role among them once it is decided. The one thing not to break: a reader in one organization
 * never reads another's people or lines.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { Story } from "@alchemy.run/domain/Story"

import { Access } from "@inventory/access-domain/Access.model"
import { CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import * as RoleChanged from "@inventory/access-domain/Member/events/RoleChanged.event"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as RoleChangeCounted from "@inventory/access-domain/Organization/events/RoleChangeCounted.event"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"

import { AuditTrail } from "../src/Activity/AuditTrail.query.ts"
import { People } from "../src/People/People.query.ts"
import {
  accessHandlersInMemory,
  ana,
  bo,
  cy,
  harborHistory,
  memberRef,
  prairie,
  prairieHistory,
  sessionOf
} from "./people.ts"

const story = Story.make(Access, { layer: accessHandlersInMemory })

it.effect("People lists the reader's own organization's people who are in, and no other organization's", () =>
  story(
    ...prairieHistory,
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "editor" })),
    Story.query(People, {}, (people) => {
      expect(A.map(people, (person) => person.memberId)).toEqual([ana.memberId, bo.memberId, cy.memberId])
      expect(A.map(people, (person) => person.userId)).toEqual(A.map([ana, bo, cy], (person) => O.some(person.userId)))
      expect(A.map(people, (person) => person.role)).toEqual(["admin", "editor", "admin"])
    })
  )
)

it.effect("AuditTrail reads a change of role as its newest line, in the reader's own organization only", () =>
  story(
    ...prairieHistory,
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.when(
      ChangeRole.Command.make({ organizationId: prairie, memberId: bo.memberId, by: ana.memberId, role: "admin" })
    ),
    Story.then(memberRef(bo), RoleChanged.Event.make({ role: "admin" })),
    Story.then(
      Organization.ref(prairie),
      RoleChangeCounted.Event.make({ memberId: bo.memberId, from: "editor", to: "admin", by: ana.memberId })
    ),
    Story.query(AuditTrail, {}, (trail) => {
      expect(A.head(trail).pipe(O.map((line) => line.action))).toEqual(O.some("ChangedRole"))
      expect(A.every(trail, (line) => line.organizationId === prairie)).toBe(true)
    })
  )
)
