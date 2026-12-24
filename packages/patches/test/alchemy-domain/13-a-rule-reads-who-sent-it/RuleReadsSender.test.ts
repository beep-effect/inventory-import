/**
 * The test of `alchemy-domain/13-a-rule-reads-who-sent-it.patch`. Without the patch the prover reads the operator in a
 * rule and finds the inputs that break it, but runs the real rule without that operator: the rule dies on a missing
 * service, and what it finds is "not proved" with no counterexample.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Counter } from "./Counter.aggregate.ts"
import { Sweeping } from "./Sweeping.decision.ts"

/** Who sent the command that breaks a rule, where the real code confirmed that it does. */
const sender = Match.type<Prove.Verdict>().pipe(
  Match.tag("Violated", ({ counterexample }) => counterexample.context),
  Match.option
)

/** Whether the rule is proved. */
const isProved = Match.type<Prove.Verdict>().pipe(
  Match.tag("Proved", () => true),
  Match.orElse(() => false)
)

const notAnAdmin = [{ name: "Operator", value: { admin: false } }]

layer(NodeServices.layer)("a rule that asks who sent the command", (it) => {
  it.effect(
    "is proved of the command that asks and broken by the one that does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Counter, { source: new URL("./Counter.aggregate.ts", import.meta.url) })
      const said = Prove.render(report)
      const verdicts = A.flatMap(report.transitions, ({ commands, name }) =>
        A.map(commands, ({ command, verdict }) => ({
          command,
          name,
          proved: isProved(verdict),
          sender: sender(verdict)
        }))
      )
      expect(verdicts, said).toEqual([
        { command: "Clear", name: "OnlyAnAdminSetsItToZero", proved: false, sender: O.some(notAnAdmin) },
        { command: "Reset", name: "OnlyAnAdminSetsItToZero", proved: true, sender: O.none() }
      ])
      expect(report.agreement.differs, said).toEqual([])
    }),
    120_000
  )

  it.effect(
    "is broken by a decision that does not ask, and so is the decision's own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(Sweeping, {
        source: new URL("./Sweeping.decision.ts", import.meta.url)
      })
      const broken = A.map(report.rules, ({ name, verdict }) => ({ name, sender: sender(verdict) }))
      expect(broken, Prove.renderDecision(report)).toEqual([
        { name: "Counter.OnlyAnAdminSetsItToZero", sender: O.some(notAnAdmin) },
        { name: "OnlyAnAdminSweeps", sender: O.some(notAnAdmin) }
      ])
    }),
    120_000
  )
})
