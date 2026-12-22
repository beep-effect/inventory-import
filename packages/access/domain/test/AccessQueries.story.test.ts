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
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Story } from "@alchemy.run/domain/Story"

import * as English from "@beep/locale/English"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"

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
    Story.query(AuditTrail, { reader: O.none() }, (trail) => {
      expect(A.head(trail).pipe(O.map((line) => line.action))).toEqual(O.some("ChangedRole"))
      expect(A.every(trail, (line) => line.organizationId === prairie)).toBe(true)
      expect(A.head(trail).pipe(O.map((line) => line.actionLabel))).toEqual(O.some("Changed a role"))
    }),
    Story.query(
      AuditTrail,
      { reader: O.some(Reader.make({ tag: readerTags.spanish, zone: English.formatters.reader.zone })) },
      (trail) => {
        expect(A.head(trail).pipe(O.map((line) => line.actionLabel))).toEqual(O.some("Cambió un rol"))
      }
    )
  )
)

it.effect(
  "accepts an audit request from before the reader was sent",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const request = yield* S.decodeUnknownEffect(AuditTrail.rpc.payloadSchema)({ input: {} }).pipe(Effect.orDie)
    expect(request.input.reader).toEqual(O.none())
  })
)

it.effect("AuditTrail keeps the newest 500 lines after 501 role changes and a later change elsewhere", () => {
  const changes = A.makeBy(501, (i) =>
    RoleChangeCounted.Event.make({
      memberId: bo.memberId,
      by: ana.memberId,
      from: i % 2 === 0 ? "editor" : "admin",
      to: i % 2 === 0 ? "admin" : "editor"
    })
  )
  return story(
    ...prairieHistory,
    Story.given(Organization.ref(prairie), ...changes),
    ...harborHistory,
    Story.provide(CurrentActor, sessionOf({ who: ana, role: "admin" })),
    Story.query(AuditTrail, { reader: O.none() }, (trail) => {
      expect(trail).toHaveLength(500)
      expect(A.every(trail, (line) => line.organizationId === prairie && line.action === "ChangedRole")).toBe(true)
      expect(A.head(trail).pipe(O.map((line) => line.detail))).toEqual(O.some("u-bo: editor to admin"))
      expect(A.last(trail).pipe(O.map((line) => line.detail))).toEqual(O.some("u-bo: admin to editor"))
    })
  )
})
