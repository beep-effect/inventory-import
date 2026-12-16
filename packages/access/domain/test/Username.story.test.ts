/**
 * How {@link Usernames} handles claims, collisions and replacement, checked through {@link UsernameReads}.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Story } from "@alchemy.run/domain/Story"

import { TypedUsername, Username } from "@inventory/access-contract/Session/values/Username.value"
import { AccountUsername } from "@inventory/access-domain/Username/AccountUsername.aggregate"
import { UsernameReads, Usernames } from "@inventory/access-domain/Username/Username.model"
import { UsernameChanged } from "@inventory/access-domain/Username/UsernameChanged.rejection"
import { UsernameClaim } from "@inventory/access-domain/Username/UsernameClaim.aggregate"
import { UsernameTaken } from "@inventory/access-domain/Username/UsernameTaken.rejection"
import * as ClaimUsername from "@inventory/access-domain/Username/commands/ClaimUsername.command"
import * as ReplaceUsername from "@inventory/access-domain/Username/commands/ReplaceUsername.command"
import * as AccountUsernameSet from "@inventory/access-domain/Username/events/AccountUsernameSet.event"
import * as UsernameClaimed from "@inventory/access-domain/Username/events/UsernameClaimed.event"
import * as UsernameReleased from "@inventory/access-domain/Username/events/UsernameReleased.event"
import { UserId } from "@inventory/kernel/Ids"

import { CurrentUsername } from "../src/Username/CurrentUsername.query.ts"
import { UsernameOwner } from "../src/Username/UsernameOwner.query.ts"

const story = Story.make(Usernames, { layer: UsernameReads })
const dana = Username.make("dana")
const second = Username.make("dana.2")
const third = Username.make("third")
const alice = UserId.make("account-alice")
const bob = UserId.make("account-bob")

it.effect(
  "decodes only the permitted ASCII spelling before comparing claim keys",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const mixed = yield* TypedUsername.decodeEffect("dANA")
    const symbols = yield* TypedUsername.decodeEffect("A_9")
    expect(mixed).toBe(dana)
    expect(symbols).toBe("a_9")
    expect(TypedUsername.decodeOption("Kate")).toEqual(O.none())
    expect(TypedUsername.decodeOption("al")).toEqual(O.none())
    expect(TypedUsername.decodeOption(Str.repeat("a", 31))).toEqual(O.none())
  })
)

it.effect("moving a claim releases the old name for a different account", () =>
  story(
    Story.when(ClaimUsername.Command.make({ userId: alice, username: dana })),
    Story.then(AccountUsername.ref(alice), AccountUsernameSet.Event.make({ username: dana })),
    Story.then(UsernameClaim.ref(dana), UsernameClaimed.Event.make({ userId: alice })),
    Story.when(ReplaceUsername.Command.make({ userId: alice, previous: dana, replacement: second })),
    Story.then(AccountUsername.ref(alice), AccountUsernameSet.Event.make({ username: second })),
    Story.then(UsernameClaim.ref(dana), UsernameReleased.Event.make({ userId: alice })),
    Story.then(UsernameClaim.ref(second), UsernameClaimed.Event.make({ userId: alice })),
    Story.query(UsernameOwner, { username: dana }, (owner) => expect(owner).toBeNull()),
    Story.query(CurrentUsername, { userId: alice }, (current) => expect(current).toBe(second)),
    Story.when(ClaimUsername.Command.make({ userId: bob, username: dana })),
    Story.then(AccountUsername.ref(bob), AccountUsernameSet.Event.make({ username: dana })),
    Story.then(UsernameClaim.ref(dana), UsernameClaimed.Event.make({ userId: bob })),
    Story.query(UsernameOwner, { username: dana }, (owner) => expect(owner).toBe(bob))
  )
)

it.effect("a taken replacement preserves both sign-in names and their owners", () =>
  story(
    Story.given(AccountUsername.ref(alice), AccountUsernameSet.Event.make({ username: dana })),
    Story.given(UsernameClaim.ref(dana), UsernameClaimed.Event.make({ userId: alice })),
    Story.given(AccountUsername.ref(bob), AccountUsernameSet.Event.make({ username: second })),
    Story.given(UsernameClaim.ref(second), UsernameClaimed.Event.make({ userId: bob })),
    Story.when(ReplaceUsername.Command.make({ userId: alice, previous: dana, replacement: second })),
    Story.rejected(UsernameTaken.make({})),
    Story.state(AccountUsername.ref(alice), dana),
    Story.state(UsernameClaim.ref(dana), alice),
    Story.state(UsernameClaim.ref(second), bob)
  )
)

it.effect("a stale setting cannot release the account's newer claim", () =>
  story(
    Story.given(AccountUsername.ref(alice), AccountUsernameSet.Event.make({ username: second })),
    Story.given(UsernameClaim.ref(second), UsernameClaimed.Event.make({ userId: alice })),
    Story.when(ReplaceUsername.Command.make({ userId: alice, previous: dana, replacement: third })),
    Story.rejected(UsernameChanged.make({})),
    Story.state(AccountUsername.ref(alice), second),
    Story.state(UsernameClaim.ref(second), alice),
    Story.state(UsernameClaim.ref(third), null)
  )
)

it.effect("a second account asking for the same spelling leaves the original claim intact", () =>
  story(
    Story.given(AccountUsername.ref(alice), AccountUsernameSet.Event.make({ username: dana })),
    Story.given(UsernameClaim.ref(dana), UsernameClaimed.Event.make({ userId: alice })),
    Story.when(ClaimUsername.Command.make({ userId: bob, username: dana })),
    Story.rejected(UsernameTaken.make({})),
    Story.state(UsernameClaim.ref(dana), alice),
    Story.state(AccountUsername.ref(bob), null)
  )
)
