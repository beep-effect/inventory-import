/**
 * What the access model's Prove tests share: a decision's report as one line a rule, how it stands and its name, so a
 * failure names the rule; and the names of the rules it keeps, each once, in order. The report itself is the message
 * printed beside a failure.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type * as Prove from "@alchemy.run/domain/Prove"

/** How a rule stands after its proof, in the report's own words. Only "proved" is a proof for every state and input. */
export const standingOf = (verdict: Prove.Verdict): string =>
  Match.valueTags(verdict, {
    Proved: () => "proved",
    Bounded: () => "proved for short lists only",
    Violated: () => "violated",
    Unconfirmed: () => "not proved",
    Misread: () => "read wrongly",
    NotTranslated: () => "not read",
    Unknown: () => "not decided"
  })

/** One line for each rule a decision must keep: how it stands, then its name. */
export const standings = (report: Prove.DecisionReport): ReadonlyArray<string> =>
  A.map(report.rules, (rule) => `${standingOf(rule.verdict)}  ${rule.name}`)

/** The lines of a report that do not say "proved": empty when every rule is. */
export const notProved = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(lines, (line) => !Str.startsWith("proved  ")(line))

/**
 * The names of the rules a decision keeps, each once and in order: an aggregate read under two names lists its rules
 * under one.
 */
export const ruleNames = (report: Prove.DecisionReport): ReadonlyArray<string> =>
  A.sort(A.dedupe(A.map(report.rules, (rule) => rule.name)), Order.String)
