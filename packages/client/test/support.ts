import { assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

/** Reads the answer a test requires, failing before using a missing answer. */
export const assertedValue = <A>(value: O.Option<A>): A => {
  const present = O.isSome(value)
  assertTrue(present)
  return value.value
}

/**
 * Dana, an admin, signed in to `organization`: the organization's id is also its name.
 *
 * @category constructors
 */
export const memberOf = (organization: string) =>
  O.some(
    Member.make({
      id: MemberId.make("mem_dana"),
      name: DisplayName.make("Dana Whitfield"),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )
