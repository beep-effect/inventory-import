/**
 * Wording for each proposal status in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

import { ProposalStatus } from "./values/ProposalStatus.value.ts"

/**
 * English text for the proposal status cases.
 *
 * @category constants
 */
export const proposalStatusBook = {
  cases: ProposalStatus,
  en: { Pending: "Waiting", Accepted: "Published", Rejected: "Returned" },
  es: {
    Pending: modelEntry({
      text: "En espera",
      sourceHash: "6e293a8c009e001103199768f7bcbea1729c59f9fc1ef2748958757f47ab99ed",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Accepted: modelEntry({
      text: "Publicada",
      sourceHash: "2ef42ec21d9300dd21ae3c7ca3711806cce3003fa4edafd22ee744fe86599799",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Rejected: modelEntry({
      text: "Devuelta",
      sourceHash: "3610231fdcabed6dbac3c4916a0061f03076cede7977856c0e77e8be3fb056d4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ProposalStatus>

/**
 * Render a proposal status in English.
 *
 * @category formatting
 */
export const englishProposalStatus = English.words.say(proposalStatusBook)
