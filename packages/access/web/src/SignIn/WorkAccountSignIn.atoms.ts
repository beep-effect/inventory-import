/**
 * Single sign-on with a work account, for the signed-out page.
 *
 * @packageDocumentation
 */

import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { signInSso } from "../Access/Auth.browser.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"

/**
 * The typed work address, held in memory when the person leaves and reopens this view.
 *
 * @category constants
 */
export const workAddress = Atom.make(Redacted.make("")).pipe(Atom.keepAlive)

/**
 * Send the person to their organization's sign-in through {@link signInSso} for the work email typed. The server
 * finds the provider by the email's domain and opens only an existing membership.
 *
 * @category programs
 */
export const signInWithWorkAccount = Atom.fn((email: Redacted.Redacted<string>) =>
  signInSso(email).pipe(withPageContext)
)
