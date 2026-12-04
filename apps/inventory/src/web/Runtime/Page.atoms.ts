/**
 * The session and tab atoms held for the page lifetime.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { actor, askedWhenChangedElsewhere, session } from "@inventory/access-web/Session/Session.atoms"
import { askedAgainWhenBack } from "@inventory/client/Connection.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"

/**
 * Who the atoms of every web package read the API for: the session's member. Asked again (`askWhoIsSignedIn`), it asks
 * the session again.
 *
 * @category getters
 */
export const signedIn = Atom.readable(
  (get) => get(actor),
  (refresh) => refresh(session)
)

/**
 * The session asked again by itself every half minute while it could not be read, and at once when the connection is
 * back: until it answers, nothing of the person's is sent.
 */
const sessionAskedAgain = askedAgainWhenBack({
  read: session,
  askAgain: (registry) => registry.refresh(session),
  mayPass: () => true
})

/**
 * Kept for the page's life, whatever is drawn.
 *
 * @category constants
 */
export const kept: ReadonlyArray<Atom.Atom<unknown>> = [thisTab, sessionAskedAgain, askedWhenChangedElsewhere]
