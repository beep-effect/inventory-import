/**
 * The test of `alchemy-symbolic/14-a-moment-is-one-a-clock-holds.patch`. Without the patch the prover answers the first
 * rule with a moment outside what a `Date` can hold: the real code cannot be run on it, and the rule is not proved.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Reminder } from "./Reminder.aggregate.ts"

layer(NodeServices.layer)("a moment a command holds", (it) => {
  it.effect(
    "is any a clock can hold, the first among them, and none beyond",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Reminder, { source: new URL("./Reminder.aggregate.ts", import.meta.url) })
      const said = Prove.render(report)
      expect(
        A.map(report.transitions, ({ name, commands }) => [name, A.map(commands, ({ verdict }) => verdict._tag)]),
        said
      ).toEqual([
        ["AClockHoldsTheMoment", ["Proved"]],
        ["NeverTheFirstMoment", ["Violated"]]
      ])
      expect(report.agreement.differs, said).toEqual([])
    }),
    120_000
  )
})
