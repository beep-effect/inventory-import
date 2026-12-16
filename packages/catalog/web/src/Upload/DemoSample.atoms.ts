/**
 * A first-use demo session may take the food sample once, in its own workspace.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { MemberKey } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"

/**
 * The member whose first demo entry offers the sample. Held only in this page's registry.
 *
 * @category constants
 */
export const demoSampleFor = Atom.make(O.none<MemberKey>()).pipe(Atom.keepAlive)

/**
 * Take the offer before starting asynchronous work, so remounts cannot start a second upload.
 *
 * @category programs
 */
export const claimDemoSample = ({
  registry,
  member
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly member: MemberKey
}): boolean => {
  if (!sameMemberKey(O.some(member), registry.get(demoSampleFor))) return false
  registry.set(demoSampleFor, O.none())
  return true
}
