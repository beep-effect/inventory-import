/**
 * How the People page says a role as a choice (its word and what it may do), when a read of it counts as failed, and
 * when a person's Remove is held because they are the organization's only admin.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { failureOf } from "@inventory/client/SayError.rules"
import { Role } from "@inventory/kernel/Role"
import type { DisplayName, Sentence } from "@inventory/kernel/Text"

import { roleCapabilityWords, roleWords } from "../Access.data.ts"

/** A role as the role boxes offer it: "Viewer: can look".
 *
 * @category formatting
 */
export const roleChoice = (role: Role): string => `${roleWords[role]}: ${roleCapabilityWords[role]}`

/** The failure of a read that is not being asked again: what the page says instead of the list.
 *
 * @category getters
 */
export const readFailure = <A, E>(read: AsyncResult.AsyncResult<A, E>): O.Option<unknown> =>
  AsyncResult.isFailure(read) && !read.waiting ? failureOf(read.cause) : O.none()

/**
 * Whether a person is the only admin among the people shown: an organization keeps an admin, so their Remove is held.
 *
 * **Details**
 *
 * `people` is the list as the page shows it, its unsaved role changes and removals included, so a second admin made an
 * editor holds the first one's Remove at once. A person who is not an admin is never the only one.
 *
 * @category predicates
 */
export const isOnlyAdmin = (asked: { readonly people: ReadonlyArray<Person>; readonly person: Person }): boolean =>
  Role.is.admin(asked.person.role) &&
  !A.some(asked.people, (other) => other.memberId !== asked.person.memberId && Role.is.admin(other.role))

/**
 * Why an only admin's Remove is held, in the sense of the server's refusal: "Dana Whitfield is the only admin. Make
 * someone else an admin first."
 *
 * @category formatting
 */
export const onlyAdminSentence = (name: DisplayName): Sentence =>
  `${name} is the only admin. Make someone else an admin first.`
