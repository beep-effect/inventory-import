/** Access model calls and receipt-aware recovery for the People page.
 *
 * **Details**
 *
 * {@link AccessMemberApi} serves the roster read in {@link modelPeople} and the writes in {@link modelRole} and
 * {@link modelRemove}. After a write, {@link readThrough} reads the roster with the receipt's commits.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type * as Command from "@alchemy.run/domain/Command"

import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import type * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import type * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import { readAsPageMember } from "@inventory/client/Member.runtime"
import { makeModelAtoms } from "@inventory/client/Model.runtime"

import { accessKeys } from "../Access.data.ts"

// The app provides the generated Context.Service. People uses only one-shot RPC.
const model = makeModelAtoms(AccessMemberApi.Client, {
  liveClient: () => AccessMemberApi.Client.pipe(Layer.effect(AccessMemberApi.Client))
})

/** The roster read through {@link AccessMemberApi} for a founded organization.
 *
 * @category constants
 */
export const modelPeople = model.queried((client, _get, atLeast) => client.People({}, { atLeast }), {
  keep: "Unwatched",
  reactivityKeys: accessKeys.people
})

// A direct write waits for its own receipt below. Refreshing here would expose an intermediate roster and Activity.
const writeOptions = { shows: O.none(), reactivityKeys: O.none() }

/** Send a role change ({@link ChangeRole.Command}) with a command id stable across retries.
 *
 * @category constructors
 */
export const modelRole = () =>
  model.command<ChangeRole.Command>()(writeOptions)((client, input, { commandId }) =>
    outlivesThePage(client.ChangeRole(input, { commandId, consistency: "eventual" }))
  )

/** Send a removal ({@link RemoveMember.Command}) with a command id stable across retries.
 *
 * @category constructors
 */
export const modelRemove = () =>
  model.command<RemoveMember.Command>()(writeOptions)((client, input, { commandId }) =>
    outlivesThePage(client.RemoveMember(input, { commandId, consistency: "eventual" }))
  )

/** A retry of the roster read in {@link modelPeople}, using every commit from the original write.
 *
 * @category programs
 */
export const readThrough = (commits: ReadonlyArray<Command.Commit>) =>
  AccessMemberApi.Client.pipe(Effect.flatMap((client) => readAsPageMember(client.People({}, { atLeast: commits }))))

/** Wait for a fresh command atom from {@link modelRole} or {@link modelRemove}, so concurrent presses each get
 * their own receipt.
 *
 * @category programs
 */
export const sendModelPress = <I, A, E>(press: {
  readonly atom: Atom.AtomResultFn<I, A, E>
  readonly input: I
  readonly registry: AtomRegistry.AtomRegistry
}) =>
  Effect.scoped(
    AtomRegistry.mount(press.registry, press.atom).pipe(
      Effect.andThen(Effect.sync(() => press.registry.set(press.atom, press.input))),
      Effect.andThen(AtomRegistry.getResult(press.registry, press.atom, { suspendOnWaiting: true }))
    )
  )

/** Space out repeated attempts by {@link readThrough} to read a committed change.
 *
 * @category constants
 */
export const recoverySchedule = Schedule.spaced(Duration.seconds(1))
