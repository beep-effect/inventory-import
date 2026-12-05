/**
 * Check the outgoing confirmations and collect the files that attest to each choice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { Linked } from "./Decisions.schema.ts"
import { ChoiceKey, ConfirmedDecisions, DecisionState, DecisionsFinding } from "./Decisions.schema.ts"
import { decisionFileOf, stateOf } from "./Supersession.rules.ts"

/**
 * Confirmations share the decision inventory even when their targets belong to another packet.
 *
 * @category getters
 */
export const confirmations = (linked: ReadonlyArray<Linked>) => {
  const decisions = A.filter(linked, (one) => O.contains(one.type, "Decision"))
  const targets = HashMap.fromIterable(A.map(decisions, (one) => [one.file, one] as const))
  const checked = A.flatMap(decisions, (one) => {
    if (!R.has(one.fields, "confirms")) return []
    const refuse = (said: string) =>
      Result.fail<DecisionsFinding>(
        DecisionsFinding.cases.ConfirmationRefused.make({
          file: one.file,
          line: O.getOrElse(R.get(one.keys, "confirms"), () => 2),
          said
        })
      )
    const state = stateOf(one.fields)
    const superseded = O.exists(state, DecisionState.is.superseded)
    if (!superseded && !O.exists(state, DecisionState.is.answered)) {
      return [
        refuse(
          "only an answered decision can confirm a choice. Remove confirms: until the confirmation says state: answered."
        )
      ]
    }
    if (one.fields.chose !== "benjamin") {
      return [
        refuse(
          "only Benjamin can confirm a delegated choice. Record his answer in a new decision with chose: benjamin."
        )
      ]
    }
    const names = S.decodeUnknownOption(ConfirmedDecisions)(one.fields.confirms)
    if (O.isNone(names) || !one.confirmsQuoted) {
      return [refuse("write a non-empty YAML list of different quoted whole decision paths without .md or #part.")]
    }
    return A.map(names.value, (name) => {
      const target = HashMap.get(targets, decisionFileOf(name))
      if (O.isNone(target)) return refuse(`${name} names no decision. Write the path of an existing delegated choice.`)
      if (target.value.file === one.file)
        return refuse("a decision cannot confirm itself. Name the earlier delegated choice.")
      if (
        A.some(ChoiceKey.literals, (key) => R.has(target.value.fields, key)) &&
        target.value.fields.chose !== "orchestrator"
      )
        return refuse(`${name} is not an orchestrator choice. Name a delegated choice or remove confirms:.`)
      return Result.succeed({ target: target.value.file, by: one.file, superseded } as const)
    })
  })
  return { findings: A.getFailures(checked), byTarget: A.groupBy(A.getSuccesses(checked), (edge) => edge.target) }
}
