/**
 * When the sign-in page offers Reload in place of its button ({@link reloadOffered}), and where a test account
 * belongs ({@link membershipsOf}).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

import { roleWords } from "../Access.data.ts"

/** The failure an ended attempt holds, while nothing is on its way: none while it runs, worked or was let go. */
const failed = <A, E>(result: AsyncResult.AsyncResult<A, E>): O.Option<Cause.Cause<E>> =>
  AsyncResult.isFailure(result) && !result.waiting ? O.some(result.cause) : O.none()

/** Whether the failure is a piece of the page's code that did not load ({@link ChunkNotLoaded}): Reload, not
 * trying again, is the way on.
 *
 * @category predicates
 */
export const reloadOffered = <A, E>(result: AsyncResult.AsyncResult<A, E>): boolean =>
  result.pipe(
    failed,
    O.exists((cause) => cause.pipe(Cause.findErrorOption, O.exists(ChunkNotLoaded.is)))
  )

/** Where the {@link TestAccount} belongs, with each role named by {@link roleWords}: one line per organization
 * ("Admin, Example Works (test)").
 *
 * @category formatting
 */
export const membershipsOf = (account: TestAccount) =>
  A.map(account.memberships, (membership) => `${roleWords[membership.role]}, ${membership.organizationName}`)
