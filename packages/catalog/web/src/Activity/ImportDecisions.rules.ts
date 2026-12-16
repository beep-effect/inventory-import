/**
 * Who proposed a changed value, who decided it and how sure the proposal was, in the words the decisions list shows.
 * The one thing a reader must not break: a value a rule applied was decided by the rule, never by the person who
 * confirmed the import.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"

import { Change, changeConfidence, changeSource } from "@inventory/catalog-contract/Import/values/Change.value"
import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"

import { importWords } from "../Import/ImportWords.data.ts"
import { importConfidenceWords, importDecisionSourceWords } from "./ImportDecisions.data.ts"

/**
 * Who proposed the value: a rule, the model or a person.
 *
 * @category getters
 */
export const proposedBy = (record: ChangeRecord): string => importDecisionSourceWords[changeSource(record.change)]

/**
 * Who decided the value: the rule that applied it, else the member's name, or the words that say none was recorded.
 *
 * @category getters
 */
export const decidedBy = (record: ChangeRecord): string =>
  Change.guards.AppliedByRule(record.change)
    ? "Rule"
    : O.match(record.decidedByName, { onNone: () => importWords.notRecorded, onSome: identity })

/**
 * How sure the proposal's source was, when the value came from a proposal.
 *
 * @category getters
 */
export const confidenceOf = (record: ChangeRecord): O.Option<string> =>
  O.map(changeConfidence(record.change), (confidence) => importConfidenceWords[confidence])
