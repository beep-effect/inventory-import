/**
 * Proves the import's 35 rules for each of its twelve commands, for every state and every input. The import also folds
 * `ImportStaged`, which only the staging records, and `ActCounted` and `GroupCounted`, which only the four decisions of
 * the review record: what they do to these rules is proved in their own tests (`Staging.prove.test.ts` for the first),
 * and this test says that those three are the only events left to them. It also says that some state
 * lets each command record, and that the code did what the prover read. Seconds, in `prove`.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as Str from "effect/String"

import * as Prove from "@alchemy.run/domain/Prove"

import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"

import { aggregateFailures, whatBroke } from "./proving.ts"

layer(NodeServices.layer)("Import", (it) => {
  it.effect(
    "each of its commands keeps every rule, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Import, {
        source: new URL("../src/Import/Import.aggregate.ts", import.meta.url)
      })
      // The report always ends on the event the import leaves to the decisions: that is said below, not a failure.
      const said = whatBroke(Str.replace(/✗ Import folds [^\n]*\n[^\n]*\n/, "")(Prove.render(report)))
      expect(aggregateFailures(report), said).toEqual([])
      // The 35 rules of a step, and past 4,096 paths the prover proves nothing: a check that adds paths shows here
      // first. The item-writing check doubles TakeBackImport from 39 paths to 78; recording a take-back's walk
      // (`MarkItemsTakenBack`, catalog-22) is 78 of its own, and waiting for that walk takes ReopenImport from 50 to 58.
      // RemoveImport also waits for a walk and for the last confirm to be recorded as written: 58 paths.
      // ConfirmImport was 94 with both its later checks: the walk's wait and the fenced plan (`ConfirmPlanExpired`).
      // It is 110 since a confirm tells whether one stands already, to count what earlier take-backs kept.
      // MatchColumn has 70 paths, 50 before a match could be withdrawn: every press carries the actor's name, so none
      // branches on a name or none.
      // RecordSuggestion has 142: 16 are for the role the person holds beside their agent (`personRole`), one of three
      // words, so each of the eight paths that record for an agent is three.
      expect(report.transitions.length, said).toBe(35)
      expect(
        A.map(report.commands, (command) => `${command.command} ${command.paths}`),
        said
      ).toEqual([
        "MatchColumn 70",
        "WithdrawAct 42",
        "RecordSuggestion 142",
        "EndSuggestionPass 50",
        "ExpireSuggestionPass 22",
        "ConfirmImport 110",
        "MarkItemsWritten 62",
        "AuthorizeConfirmPlanExpiry 94",
        "TakeBackImport 78",
        "MarkItemsTakenBack 78",
        "ReopenImport 58",
        "RemoveImport 58"
      ])
      // The three events no command of the import records: the staging and the four decisions of the review do, and
      // their tests prove it.
      expect(A.sort(report.outside, Order.String)).toEqual(["ActCounted", "GroupCounted", "ImportStaged"])
      // Every check of every schema is one the prover reads, so a broken rule comes back with its counterexample.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
    }),
    600_000
  )
})
