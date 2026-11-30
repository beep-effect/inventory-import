/**
 * The two sentences for a request that acts as nobody.
 *
 * @packageDocumentation
 */

import type { Sentence } from "@inventory/kernel/Text"

/** The sentence for a request with no session. */
export const signInSentence: Sentence = "Sign in to continue."

/**
 * Why a signed-in person acts as nobody: they chose no organization yet, or they were removed from the one they
 * chose. It never repeats a value the request sent.
 *
 * @category sentences
 */
export const noActorSentence = (choseAnOrganization: boolean): Sentence =>
  choseAnOrganization
    ? "You are no longer a member of that organization."
    : "You are signed in but not part of an organization yet."
