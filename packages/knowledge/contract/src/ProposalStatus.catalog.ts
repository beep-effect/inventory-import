/**
 * Wording for each proposal status in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { ProposalStatus } from "./values/ProposalStatus.value.ts"

/**
 * English text for the proposal status cases.
 *
 * @category constants
 */
export const proposalStatusBook = {
  cases: ProposalStatus,
  en: { Pending: "Waiting", Accepted: "Published", Rejected: "Returned" },
  es: {},
  "es-MX": {}
} satisfies Book<typeof ProposalStatus>

/**
 * Render a proposal status in English.
 *
 * @category formatting
 */
export const englishProposalStatus = English.words.say(proposalStatusBook)
