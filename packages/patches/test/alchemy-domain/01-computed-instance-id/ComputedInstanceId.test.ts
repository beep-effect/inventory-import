/**
 * The test of `alchemy-domain/01-computed-instance-id.patch`. Without the patch the rule below is "not proved", with
 * the sentence "the real code keeps Card.ACardKeepsItsAuthor on it" and no state: the prover replays the solver's
 * answer on the stream `Card/`, and the real `keyOf` reads `Card//`. A rule a decision keeps is "read wrongly" without
 * it: the real code is checked on the empty id too, finds no author there, and records nothing.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"

import * as Prove from "@alchemy.run/domain/Prove"

import { Card, CardWritten } from "./Card.aggregate.ts"
import { RewritingCard } from "./RewritingCard.decision.ts"
import { WriteCard, WritingCard } from "./WritingCard.decision.ts"
import { WritingSecondCard } from "./WritingSecondCard.decision.ts"

layer(NodeServices.layer)("a rule a decision breaks, where keyOf builds the id from two fields", (it) => {
  it.effect(
    "comes back violated, with the state and the command that break it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(WritingCard, {
        source: new URL("./WritingCard.decision.ts", import.meta.url)
      })
      const rule = A.findFirst(report.rules, ({ name }) => name === "Card.ACardKeepsItsAuthor")
      assertTrue(O.isSome(rule), "expected the card author rule in the report")
      const witness = Match.value(rule.value.verdict).pipe(
        Match.tag("Violated", ({ counterexample }) => counterexample),
        Match.option
      )
      assertTrue(O.isSome(witness), Prove.renderDecision(report))

      const { state, command, events, after } = witness.value
      assertTrue(S.is(WriteCard)(command), "expected a WriteCard command in the counterexample")
      const event = A.head(events)
      assertTrue(O.isSome(event) && S.is(CardWritten)(event.value), "expected a recorded CardWritten event")
      expect(event.value.by).toBe(command.by)

      const snapshot = S.is(S.Struct({ card: Card.definition.state }))
      assertTrue(snapshot(state), "expected the prior card state")
      assertTrue(snapshot(after), "expected the resulting card state")
      expect(state.card.by).not.toBe("")
      expect(after.card.by).toBe(command.by)
      expect(after.card.by).not.toBe(state.card.by)
    }),
    120_000
  )

  it.effect(
    "replays the second read with its computed stream ID and shows its overwritten author",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(WritingSecondCard, {
        source: new URL("./WritingSecondCard.decision.ts", import.meta.url)
      })
      expect(report.reads).toEqual([
        { name: "spare", aggregate: "Card" },
        { name: "card", aggregate: "Card" }
      ])
      const rule = A.findFirst(report.rules, ({ name }) => name === "Card.ACardKeepsItsAuthor")
      assertTrue(O.isSome(rule), "expected the card author rule in the report")
      const witness = Match.value(rule.value.verdict).pipe(
        Match.tag("Violated", ({ counterexample }) => counterexample),
        Match.option
      )
      assertTrue(O.isSome(witness), Prove.renderDecision(report))

      const { state, command, events, after } = witness.value
      const snapshot = S.is(S.Struct({ spare: Card.definition.state, card: Card.definition.state }))
      assertTrue(snapshot(state), "expected the prior state of both cards")
      assertTrue(snapshot(after), "expected the resulting state of both cards")
      assertTrue(S.is(WriteCard)(command), "expected a WriteCard command in the counterexample")
      expect(state.card.by).not.toBe("")
      expect(state.card.by).not.toBe(command.by)
      expect(events).toEqual([CardWritten.make({ by: command.by })])
      expect(after.card.by).toBe(command.by)
      expect(after.spare).toEqual(state.spare)
    }),
    120_000
  )
})

layer(NodeServices.layer)("a rule a decision keeps, where keyOf builds the id from two fields", (it) => {
  it.effect(
    "comes back proved: the real code is checked on the card the prover read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(RewritingCard, {
        source: new URL("./RewritingCard.decision.ts", import.meta.url)
      })
      const proved = A.some(
        report.rules,
        ({ name, verdict }) =>
          name === "Card.ACardKeepsItsAuthor" &&
          Match.value(verdict).pipe(
            Match.tag("Proved", () => true),
            Match.orElse(() => false)
          )
      )
      assertTrue(proved, Prove.renderDecision(report))
    }),
    120_000
  )
})
