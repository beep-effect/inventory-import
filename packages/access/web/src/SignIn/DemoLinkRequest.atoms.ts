/**
 * The request for a new demo sign-in email.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import type { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"

import { requestDemoLink } from "../Session/DemoLink.browser.ts"

/**
 * Send a sign-in link request and remember its generic result.
 *
 * @category programs
 */
export const askForDemoLink = Atom.fn((mailbox: DemoMailbox) => requestDemoLink(mailbox))
