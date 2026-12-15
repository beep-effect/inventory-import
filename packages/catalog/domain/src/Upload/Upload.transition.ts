/**
 * The rules of every step of an upload: what a command, or the staging decision, may make of the state before it.
 * Each is written here with its type on its name: the lock keeps a rule's text, and this is that text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as UploadState from "./Upload.state.ts"

/** One step of an upload: the states around what a command or the staging decision recorded on it. */
type Transition = { readonly before: UploadState.State; readonly after: UploadState.State }
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * An upload ends once: one that became an import, was cancelled or ended at its deadline stays as it ended.
 *
 * @category properties
 */
export const AnUploadEndsOnce: Rule = ({ before, after }) =>
  (!UploadState.guards.Finished(before) || UploadState.guards.Finished(after))
  && (!UploadState.guards.Discarded(before) || UploadState.guards.Discarded(after))
  && (!UploadState.guards.Expired(before) || UploadState.guards.Expired(after))

/**
 * An upload that was begun is never unbegun again.
 *
 * @category properties
 */
export const ABegunUploadStaysBegun: Rule = ({ before, after }) =>
  UploadState.guards.Unbegun(before) || !UploadState.guards.Unbegun(after)

/**
 * Only the member who began an upload finishes it or cancels it, acting in the organization it was begun in. The
 * deadline is not asked: an upload that expires names no one.
 *
 * @category properties
 */
export const OnlyItsStarterFinishesOrDiscardsIt: Asked = Effect.fn("Upload.OnlyItsStarterFinishesOrDiscardsIt")(
  function* ({ before, after }): Effect.fn.Return<boolean, never, CurrentActor> {
    if (!UploadState.guards.Uploading(before)) return true
    if (!UploadState.guards.Finished(after) && !UploadState.guards.Discarded(after)) return true
    const actor = yield* CurrentActor
    return actor.memberId === before.by && actor.organizationId === before.organizationId
  }
)

/**
 * An upload that was begun keeps its organization: no step between two begun states changes it.
 *
 * @category properties
 */
export const AnUploadNeverChangesOrganization: Rule = ({ before, after }) =>
  UploadState.guards.Unbegun(before)
  || UploadState.guards.Unbegun(after)
  || before.organizationId === after.organizationId

/**
 * An upload that was begun keeps the member who began it.
 *
 * @category properties
 */
export const AnUploadKeepsItsStarter: Rule = ({ before, after }) =>
  UploadState.guards.Unbegun(before) || UploadState.guards.Unbegun(after) || before.by === after.by
