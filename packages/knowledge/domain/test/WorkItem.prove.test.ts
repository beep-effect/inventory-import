/**
 * Each of the four commands must preserve all eight transition rules.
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

import * as Prove from "@alchemy.run/domain/Prove"

import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"

import { proofInputs } from "./proofInputs.ts"

layer(NodeServices.layer)("WorkItem", (it) => {
  it.effect(
    "53. every command preserves all eight transition rules",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(WorkItem, {
        opaque: proofInputs,
        source: new URL("../src/WorkItem/WorkItem.aggregate.ts", import.meta.url)
      })
      const said = Prove.render(report)
      expect(
        A.sort(
          A.map(report.transitions, (rule) => rule.name),
          Order.String
        ),
        said
      ).toEqual([
        "AWithdrawalIsFinal",
        "AcceptedAtTheReviewedHead",
        "AnAgentsClearedCarriesItsProbe",
        "AnAgentsRefutedCarriesAProbe",
        "EveryRulingIsSigned",
        "OnlyAPersonRules",
        "OnlyAnAdminRules",
        "RecordedTimeNeverGoesBack"
      ])
      expect(report.commands, said).toHaveLength(4)
      expect(Prove.proved(report), said).toBe(true)
    }),
    // Leave ten minutes of the model job for setup and the other packages.
    3_000_000
  )
})
