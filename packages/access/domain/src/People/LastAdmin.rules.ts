/**
 * The sentences said when a change would leave no admin, when the person named is not a member, and when nobody has
 * set up the organization.
 *
 * @packageDocumentation
 */

import type { DisplayName, Sentence } from "@inventory/kernel/Text"

/**
 * The sentence for a change that would leave the organization with no admin.
 *
 * @see {@link personNotFoundSentence} for the refusal of a person who is not a member
 * @category formatting
 */
export const lastAdminSentence = (who: {
  readonly person: DisplayName
  readonly organization: DisplayName
}): Sentence => `${who.person} is the only admin of ${who.organization}. Make someone else an admin first.`

/**
 * The sentence for a member the address names who is not in the organization.
 *
 * @category constants
 */
export const personNotFoundSentence: Sentence = "That person is not a member of your organization."

/**
 * The sentence for a change to the people of an organization no operator has set up.
 *
 * @see {@link personNotFoundSentence} for the refusal of a person who is not a member
 * @category constants
 */
export const organizationNotSetUpSentence: Sentence =
  "People can be changed once an operator has set up this organization."
