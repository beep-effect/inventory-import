/**
 * Check the outgoing confirmations and collect the files that attest to each choice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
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
  const findings = A.empty<DecisionsFinding>()
  const edges = A.empty<{ readonly target: string; readonly by: string; readonly superseded: boolean }>()
  for (const one of decisions) {
    if (!R.has(one.fields, "confirms")) continue
    const refuse = (said: string) =>
      findings.push(
        DecisionsFinding.cases.ConfirmationRefused.make({
          file: one.file,
          line: O.getOrElse(R.get(one.keys, "confirms"), () => 2),
          said
        })
      )
    const state = stateOf(one.fields)
    const superseded = O.exists(state, DecisionState.is.superseded)
    if (!superseded && !O.exists(state, DecisionState.is.answered)) {
      refuse(
        "only an answered decision can confirm a choice. Remove confirms: until the confirmation says state: answered."
      )
      continue
    }
    if (one.fields.chose !== "benjamin") {
      refuse("only Benjamin can confirm a delegated choice. Record his answer in a new decision with chose: benjamin.")
      continue
    }
    const names = S.decodeUnknownOption(ConfirmedDecisions)(one.fields.confirms)
    if (O.isNone(names) || !one.confirmsQuoted) {
      refuse("write a non-empty YAML list of different quoted whole decision paths without .md or #part.")
      continue
    }
    for (const name of names.value) {
      const target = HashMap.get(targets, decisionFileOf(name))
      if (O.isNone(target)) refuse(`${name} names no decision. Write the path of an existing delegated choice.`)
      else if (target.value.file === one.file)
        refuse("a decision cannot confirm itself. Name the earlier delegated choice.")
      else if (
        A.some(ChoiceKey.literals, (key) => R.has(target.value.fields, key)) &&
        target.value.fields.chose !== "orchestrator"
      )
        refuse(`${name} is not an orchestrator choice. Name a delegated choice or remove confirms:.`)
      else edges.push({ target: target.value.file, by: one.file, superseded })
    }
  }
  return { findings, byTarget: A.groupBy(edges, (edge) => edge.target) }
}
