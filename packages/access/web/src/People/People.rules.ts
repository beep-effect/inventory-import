/**
 * How the People page says a role as a choice (its word and what it may do), and when a read of it counts as failed.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { failureOf } from "@inventory/client/SayError.rules"
import type { Role } from "@inventory/kernel/Role"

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
