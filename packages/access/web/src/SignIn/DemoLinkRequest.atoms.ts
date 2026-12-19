/**
 * The request for a new demo sign-in email.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"

import { requestDemoLink } from "../Session/DemoLink.browser.ts"

/**
 * Keep the validation and generic result from {@link requestDemoLink} only while this request dialog is open.
 *
 * @category programs
 */
export const DemoMailScope = ScopedAtom.make(() =>
  Atom.make({
    invalid: Atom.make(false),
    ask: Atom.fn((mailbox: DemoMailbox) => requestDemoLink(mailbox))
  })
)
