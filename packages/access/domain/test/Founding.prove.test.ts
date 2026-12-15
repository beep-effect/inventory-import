/**
 * Proves `Founding`, the decision behind `FoundOrganization`, for every state of the organization and its first admin's record and every input: an organization founded once, with one admin who is the account the command names, and every rule of the
 * two aggregates it records on. A rule that is no longer proved fails here by name. What it holds is what must never
 * happen; that a valid act is taken is a story's (`Founding.story.test.ts`).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Founding } from "../src/People/Founding.decision.ts"
import { notProved, ruleNames, standingOf, standings } from "./proving.ts"

layer(NodeServices.layer)("Founding", (it) => {
  it.effect(
    "keeps every rule of the organization, of the member and its own, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.decisionReport(Founding, {
        source: new URL("../src/People/Founding.decision.ts", import.meta.url)
      })
      const said = Prove.renderDecision(report)
      // Ours, because `Prove` takes no lock: what is not proved, by name, with what the solver found.
      expect(notProved(standings(report)), said).toEqual([])
      // The rules it keeps: the aggregates' under their names, then its own.
      expect(ruleNames(report), said).toEqual([
        "AnOrganizationIsFoundedOnce",
        "Member.AMemberKeepsItsOrganizationAndAccount",
        "Organization.AFoundedOrganizationStaysFounded",
        "Organization.AnOrganizationKeepsAnAdmin",
        "TheFounderIsTheAccountNamed",
        "TheFounderIsTheOneAdmin"
      ])
      // Every state it leaves is one its aggregate's schema allows.
      expect(standingOf(report.schema), said).toBe("proved")
      // Some state lets it record: it is not proved only because it never does anything.
      expect(report.accepted, said).toBe(true)
      // No input makes the real decide die.
      expect(report.dies, said).toBeUndefined()
      // Past 4,096 paths the prover proves nothing: a rule or a check that adds paths shows here first.
      expect(report.paths, said).toBeLessThanOrEqual(4_096)
      // Every check of every schema is one the prover reads, and the code did what it read.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
      expect(report.agreement.differs, said).toEqual([])
    }),
    1_500_000
  )
})
