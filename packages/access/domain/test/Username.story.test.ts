/**
 * The sign-in name of a member through claims, collisions and replacement.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as S from "effect/Schema"

import { Story } from "@alchemy.run/domain/Story"

import { TypedUsername } from "@inventory/access-contract/Session/values/Username.value"
import {
  AccountUsername,
  AccountUsernameSet,
  ClaimUsername,
  CurrentUsername,
  ReplaceUsername,
  UsernameChanged,
  UsernameClaim,
  UsernameClaimed,
  UsernameOwner,
  UsernameReads,
  UsernameReleased,
  Usernames,
  UsernameTaken
} from "@inventory/access-domain/Username/Username.model"
import { UserId } from "@inventory/kernel/Ids"

const story = Story.make(Usernames, { layer: UsernameReads })
const readName = S.decodeUnknownSync(TypedUsername)
const dana = readName("Dana")
const second = readName("dana.2")
const alice = UserId.make("account-alice")
const bob = UserId.make("account-bob")

it("decodes only the permitted ASCII spelling before comparing claim keys", () => {
  expect(readName("dANA")).toBe(dana)
  expect(readName("A_9")).toBe("a_9")
  expect(S.decodeUnknownOption(TypedUsername)("Kate")._tag).toBe("None")
  expect(S.decodeUnknownOption(TypedUsername)("al")._tag).toBe("None")
  expect(S.decodeUnknownOption(TypedUsername)("a".repeat(31))._tag).toBe("None")
})

it.effect("moving a claim releases the old name for a different account", () =>
  story(
    Story.when(ClaimUsername.make({ userId: alice, username: dana })),
    Story.then(AccountUsername.ref(alice), new AccountUsernameSet({ username: dana })),
    Story.then(UsernameClaim.ref(dana), new UsernameClaimed({ userId: alice })),
    Story.when(ReplaceUsername.make({ userId: alice, previous: dana, replacement: second })),
    Story.then(AccountUsername.ref(alice), new AccountUsernameSet({ username: second })),
    Story.then(UsernameClaim.ref(dana), new UsernameReleased({ userId: alice })),
    Story.then(UsernameClaim.ref(second), new UsernameClaimed({ userId: alice })),
    Story.query(UsernameOwner, { username: dana }, (owner) => expect(owner).toBeNull()),
    Story.query(CurrentUsername, { userId: alice }, (current) => expect(current).toBe(second)),
    Story.when(ClaimUsername.make({ userId: bob, username: readName("DANA") })),
    Story.then(AccountUsername.ref(bob), new AccountUsernameSet({ username: dana })),
    Story.then(UsernameClaim.ref(dana), new UsernameClaimed({ userId: bob })),
    Story.query(UsernameOwner, { username: dana }, (owner) => expect(owner).toBe(bob))
  )
)

it.effect("a taken replacement preserves both sign-in names and their owners", () =>
  story(
    Story.given(AccountUsername.ref(alice), new AccountUsernameSet({ username: dana })),
    Story.given(UsernameClaim.ref(dana), new UsernameClaimed({ userId: alice })),
    Story.given(AccountUsername.ref(bob), new AccountUsernameSet({ username: second })),
    Story.given(UsernameClaim.ref(second), new UsernameClaimed({ userId: bob })),
    Story.when(ReplaceUsername.make({ userId: alice, previous: dana, replacement: second })),
    Story.rejected(new UsernameTaken()),
    Story.state(AccountUsername.ref(alice), dana),
    Story.state(UsernameClaim.ref(dana), alice),
    Story.state(UsernameClaim.ref(second), bob)
  )
)

it.effect("a stale setting cannot release the account's newer claim", () =>
  story(
    Story.given(AccountUsername.ref(alice), new AccountUsernameSet({ username: second })),
    Story.given(UsernameClaim.ref(second), new UsernameClaimed({ userId: alice })),
    Story.when(ReplaceUsername.make({ userId: alice, previous: dana, replacement: readName("third") })),
    Story.rejected(new UsernameChanged()),
    Story.state(AccountUsername.ref(alice), second),
    Story.state(UsernameClaim.ref(second), alice),
    Story.state(UsernameClaim.ref(readName("third")), null)
  )
)

it.effect("a second account asking for the same spelling leaves the original claim intact", () =>
  story(
    Story.given(AccountUsername.ref(alice), new AccountUsernameSet({ username: dana })),
    Story.given(UsernameClaim.ref(dana), new UsernameClaimed({ userId: alice })),
    Story.when(ClaimUsername.make({ userId: bob, username: readName("DANA") })),
    Story.rejected(new UsernameTaken()),
    Story.state(UsernameClaim.ref(dana), alice),
    Story.state(AccountUsername.ref(bob), null)
  )
)
