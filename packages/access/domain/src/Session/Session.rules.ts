/**
 * The two sentences for a request that acts as nobody.
 *
 * @packageDocumentation
 */

import { AccessReason, sayAccessReason } from "@inventory/kernel/AccessError"
import type { Sentence } from "@inventory/kernel/Text"

/**
 * The sentence for a request with no session.
 *
 * @see {@link noActorSentence} for the response when the session exists but has no active membership
 * @category constants
 */
export const signInSentence: Sentence = sayAccessReason(AccessReason.cases.SignIn.make({}))

/**
 * Why a signed-in person acts as nobody: they chose no organization yet, or they were removed from the one they
 * chose. It never repeats a value the request sent.
 *
 * @see {@link signInSentence} for the response when there is no session at all
 * @category formatting
 */
export const noActorSentence = (choseAnOrganization: boolean): Sentence =>
  sayAccessReason(
    choseAnOrganization ? AccessReason.cases.MembershipEnded.make({}) : AccessReason.cases.NoOrganization.make({})
  )
