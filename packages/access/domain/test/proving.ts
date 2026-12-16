/**
 * How {@link decisionFailures} reports a failed proof: each rule of a decision's report that is not proved, by its
 * verdict and its name, so a failure names the rule; the names of the rules it keeps, each once, in order; and what
 * else its report says is wrong. The report itself is the message printed beside a failure.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as Order from "effect/Order"

import type * as Prove from "@alchemy.run/domain/Prove"

/** Whether a verdict is a proof for every state and input: only `Proved` is; `Bounded` holds for short lists only. */
const isProved = Match.type<Prove.Verdict>().pipe(
  Match.tag("Proved", () => true),
  Match.orElse(() => false)
)

/** Each rule of a decision's report that is not proved, as its verdict then its name: empty when every rule is. */
export const notProved = (report: Prove.DecisionReport): ReadonlyArray<string> =>
  A.map(
    A.filter(report.rules, (rule) => !isProved(rule.verdict)),
    (rule) => `${rule.verdict._tag}  ${rule.name}`
  )

/**
 * The names of the rules a decision keeps, each once and in order: an aggregate read under two names lists its rules
 * under one.
 */
export const ruleNames = (report: Prove.DecisionReport): ReadonlyArray<string> =>
  A.sort(A.dedupe(A.map(report.rules, (rule) => rule.name)), Order.String)

/**
 * What a decision's report says is wrong beside its rules, one line each: a state it leaves that its schema does not
 * allow, no state that lets it record (so it is proved only because it never does anything), an input that makes the
 * real decide die, more paths than the 4,096 past which the prover proves nothing, a check of a schema the prover does
 * not read or the code did not keep, and a path where the code did otherwise than the prover read. Empty when nothing
 * is.
 */
export const decisionFailures = (report: Prove.DecisionReport): ReadonlyArray<string> => [
  ...(isProved(report.schema) ? [] : [`${report.schema._tag}  the states it leaves`]),
  ...(report.accepted === true ? [] : ["no state lets it record"]),
  ...A.map(A.fromNullishOr(report.dies), (death) => `an input makes the real decide die: ${death.defect}`),
  ...(report.paths <= 4_096 ? [] : [`${report.paths} paths, past the 4,096 the prover proves`]),
  ...A.map(report.unread, (check) => `not read by the prover: ${check}`),
  ...A.map(report.unkept, (check) => `not kept by the code: ${check}`),
  ...A.map(report.agreement.differs, (path) => `the code differs from what was read: ${path}`)
]
