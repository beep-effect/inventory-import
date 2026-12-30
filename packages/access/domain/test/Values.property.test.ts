/**
 * Generate access values from production schemas, including {@link AccessSeedInput}.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { AccessSeedInput, MembershipLink } from "@inventory/access-domain/AccessState.memory"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { SignUpInvited, SignUpOpen, SignUpRule } from "@inventory/access-domain/Session/values/SignUpRule.value"
import { SignUpSetting } from "@inventory/access-domain/Session/values/SignUpSetting.value"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"

it.each([
  ["AccessSeedInput", AccessSeedInput],
  ["Account", Account],
  ["MembershipLink", MembershipLink],
  ["SignedInUser", SignedInUser],
  ["SignUpRule", SignUpRule],
  ["SignUpOpen", SignUpOpen],
  ["SignUpInvited", SignUpInvited],
  ["SignUpSetting", SignUpSetting]
] as const)("%s generates only valid values", (_name, schema) => {
  new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
})
