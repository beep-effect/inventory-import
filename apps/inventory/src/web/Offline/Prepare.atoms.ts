/**
 * An explicit press on the signed-in page starts the preparation.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import type { MemberKey } from "@inventory/kernel/Member"

import { prepare } from "./Enrollment.browser.ts"

/**
 * Never start preparation as a side effect of reading the session.
 *
 * @category programs
 */
export const prepareBrowser = Atom.fn((member: MemberKey) => prepare(member))
