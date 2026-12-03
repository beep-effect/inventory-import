/**
 * The words of a changed value's provenance: how it came into force, as an Activity row says it and as an import's
 * change records store it (`importChange.how`).
 *
 * @packageDocumentation
 */

import type { ChangeHow } from "./values/ImportChange.value.ts"

/**
 * How a changed value came into force, in the words an Activity row says and an import's change records store: the
 * words `ChangeHow` held before its members were PascalCase.
 *
 * @example changeHowWords.AppliedByRule // "applied by a rule"
 */
export const changeHowWords: Readonly<Record<ChangeHow, string>> = {
  AcceptedProposal: "accepted a proposal",
  Typed: "typed or chose a value",
  AppliedByRule: "applied by a rule"
}
