/**
 * Generate access values from production schemas, including {@link AccessSeedInput} and the tagged outcomes
 * of adding a person ({@link AddWrite}), changing a role ({@link RoleWrite}) and removing a person ({@link RemoveWrite}).
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { AccessSeedInput, MembershipLink } from "@inventory/access-domain/AccessState.memory"
import { AdminCandidate } from "@inventory/access-domain/People/LastAdmin.rules"
import { AddPersonWrite, RemovePersonWrite, SetRoleWrite } from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { AddWrite } from "@inventory/access-domain/People/values/AddWrite.value"
import { RemoveWrite } from "@inventory/access-domain/People/values/RemoveWrite.value"
import { RoleWrite } from "@inventory/access-domain/People/values/RoleWrite.value"
import { SignUpInvited, SignUpOpen, SignUpRule } from "@inventory/access-domain/Session/values/SignUpRule.value"
import { SignUpSetting } from "@inventory/access-domain/Session/values/SignUpSetting.value"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"

import { PeopleAction, PeopleChange, Said } from "../src/internal/peopleAudit.ts"

it.each([
  ["AccessSeedInput", AccessSeedInput],
  ["Account", Account],
  ["AdminCandidate", AdminCandidate],
  ["PeopleAction", PeopleAction],
  ["PeopleChange", PeopleChange],
  ["Said", Said],
  ["MembershipLink", MembershipLink],
  ["AddPersonWrite", AddPersonWrite],
  ["SetRoleWrite", SetRoleWrite],
  ["RemovePersonWrite", RemovePersonWrite],
  ["SignedInUser", SignedInUser],
  ["SignUpRule", SignUpRule],
  ["SignUpOpen", SignUpOpen],
  ["SignUpInvited", SignUpInvited],
  ["SignUpSetting", SignUpSetting],
  ["AddWrite", AddWrite],
  ["AddWrite.added", AddWrite.cases.Added],
  ["AddWrite.alreadyMember", AddWrite.cases.AlreadyMember],
  ["RoleWrite", RoleWrite],
  ["RoleWrite.changed", RoleWrite.cases.Changed],
  ["RoleWrite.lastAdmin", RoleWrite.cases.LastAdmin],
  ["RoleWrite.missing", RoleWrite.cases.Missing],
  ["RemoveWrite", RemoveWrite],
  ["RemoveWrite.removed", RemoveWrite.cases.Removed],
  ["RemoveWrite.lastAdmin", RemoveWrite.cases.LastAdmin],
  ["RemoveWrite.missing", RemoveWrite.cases.Missing]
] as const)("%s generates only valid values", (_name, schema) => {
  new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
})
