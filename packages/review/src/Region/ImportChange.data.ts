/**
 * The words of a changed value's provenance: how it came into force, as an Activity row says it and as an import's
 * change records store it (`importChangeRow.how`).
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { ChangeHow } from "./values/ImportChange.value.ts"

/**
 * How a changed value came into force, in the words an Activity row says and an import's change records store: the
 * words `ChangeHow` held before its members were PascalCase.
 *
 * **Example** (Labeling an edit made by a rule)
 *
 * ```ts
 * import { changeHowWords } from "@inventory/review/Region/ImportChange.data"
 *
 * changeHowWords.AppliedByRule // => "applied by a rule"
 * ```
 *
 * @category constants
 */
export const changeHowWords: R.ReadonlyRecord<ChangeHow, string> = {
  AcceptedProposal: "accepted a proposal",
  Typed: "typed or chose a value",
  AppliedByRule: "applied by a rule"
}
