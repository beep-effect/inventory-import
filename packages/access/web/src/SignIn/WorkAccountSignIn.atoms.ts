/**
 * Single sign-on with a work account, for the signed-out page.
 *
 * @packageDocumentation
 */

import type * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import { signInSso } from "../Access/Auth.browser.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"

/**
 * Send the person to their organization's sign-in for the work email typed. The server finds the provider by the
 * email's domain and opens only an existing membership.
 *
 * @category programs
 */
export const signInWithWorkAccount = Atom.fn((email: Redacted.Redacted<string>) =>
  signInSso(email).pipe(withPageContext)
)
