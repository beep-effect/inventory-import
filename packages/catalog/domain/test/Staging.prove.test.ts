/**
 * Proves `Staging`, the decision behind `StageImport`, for every state of the upload and the import and every input:
 * its own seven rules, and every rule of the two aggregates it records on. A rule that is no longer proved fails here
 * by name. What it holds is what must never happen: an import staged from no upload on its way, by anyone but the
 * upload's starter, in another organization, or with the upload left unfinished. That a valid staging is taken is a
 * story's (`Upload.story.test.ts`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Staging } from "../src/Staging/Staging.decision.ts"
import { missingRules, notProved, standingOf, standings, whatBroke } from "./proving.ts"

layer(NodeServices.layer)("Staging", (it) => {
  it.effect(
    "keeps every rule of the upload, of the import and its own, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(Staging, {
        source: new URL("../src/Staging/Staging.decision.ts", import.meta.url)
      })
      const said = whatBroke(Prove.renderDecision(report))
      // Ours, because `Prove` takes no lock and no `require`: what is not proved, by name, with what the solver found.
      // Which rules there are, and that each stays proved, is the library's, in the search of the whole model.
      expect(notProved(standings(report)), said).toEqual([])
      // The rules of every aggregate it reads are there. Both have commands of their own, so the rules of who may
      // change them are their own and the decision's seven.
      expect(missingRules({ report, decision: Staging }), said).toEqual([])
      // Every state it leaves is one its aggregate's schema allows.
      expect(standingOf(report.schema), said).toBe("proved")
      // Some state lets it record: it is not proved only because it never does anything.
      expect(report.accepted, said).toBe(true)
      // Past 4,096 paths the prover proves nothing: a rule or a check that adds paths shows here first.
      expect(report.paths, said).toBeLessThanOrEqual(4_096)
      // Every check of every schema is one the prover reads, so a broken rule comes back with its counterexample.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
    }),
    1_500_000
  )
})
