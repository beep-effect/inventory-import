/**
 * The real `Group` aggregate of `@inventory/catalog-domain`, with bare `{ description }` records, against its port in
 * `Group/` and `Review/`, whose five blocks (the aggregate, its two events, the two decisions that record on it) take
 * `$I.named(...)`: the library's own prover, run on each with its own decisions, proves the same rules, finds the same
 * blocks and prints the same report.
 *
 * @packageDocumentation
 */
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import * as Str from "effect/String"

import * as Prove from "@alchemy.run/domain/Prove"

import { Group as RealGroup } from "../../../../../packages/catalog/domain/src/Group/Group.aggregate.ts"
import { DecidingGroup } from "../../../../../packages/catalog/domain/src/Review/DecidingGroup.decision.ts"
import { UndoingGroup } from "../../../../../packages/catalog/domain/src/Review/UndoingGroup.decision.ts"
import { Group as PortedGroup } from "./Group/Group.aggregate.ts"
import { DecidingGroup as PortedDecidingGroup } from "./Review/DecidingGroup.decision.ts"
import { UndoingGroup as PortedUndoingGroup } from "./Review/UndoingGroup.decision.ts"

const ported = [
  { decision: PortedDecidingGroup, source: new URL("./Review/DecidingGroup.decision.ts", import.meta.url) },
  { decision: PortedUndoingGroup, source: new URL("./Review/UndoingGroup.decision.ts", import.meta.url) }
]

const real = [
  {
    decision: DecidingGroup,
    source: new URL("../../../../../packages/catalog/domain/src/Review/DecidingGroup.decision.ts", import.meta.url)
  },
  {
    decision: UndoingGroup,
    source: new URL("../../../../../packages/catalog/domain/src/Review/UndoingGroup.decision.ts", import.meta.url)
  }
]

/** Every verdict of a report, as `<rule> <command>: <verdict>`, in the report's order. */
const verdicts = (report: Prove.Report): ReadonlyArray<string> =>
  A.flatMap(report.transitions, (rule) =>
    A.map(rule.commands, (command) => `${rule.name} ${command.command}: ${command.verdict._tag}`)
  )

layer(NodeServices.layer)("blocks: the real Group under the prover, before and after $I.named", (it) => {
  it.effect(
    "the same rules, all proved, the same commands, and the same printed report",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const before = yield* Prove.report(RealGroup, {
        source: new URL("../../../../../packages/catalog/domain/src/Group/Group.aggregate.ts", import.meta.url),
        decisions: real
      })
      const after = yield* Prove.report(PortedGroup, {
        source: new URL("./Group/Group.aggregate.ts", import.meta.url),
        decisions: ported
      })
      const said = Prove.render(after)
      // Every rule proved after, as before.
      expect(Prove.proved(before), Prove.render(before)).toBe(true)
      expect(Prove.proved(after), said).toBe(true)
      expect(A.every(verdicts(after), Str.endsWith(": Proved")), said).toBe(true)
      // The prover found the same blocks: the aggregate by its literal, the two decisions as commands, nothing outside.
      expect(after.aggregate).toBe("Group")
      expect(A.map(after.commands, (c) => c.command)).toEqual(A.map(before.commands, (c) => c.command))
      expect(A.map(after.transitions, (t) => t.name)).toEqual(A.map(before.transitions, (t) => t.name))
      expect(verdicts(after)).toEqual(verdicts(before))
      expect([after.outside, after.unread, after.unkept]).toEqual([before.outside, before.unread, before.unkept])
      expect(after.agreement.differs).toEqual([])
      // The report as the library prints it, byte for byte.
      expect(said).toBe(Prove.render(before))
    }),
    600_000
  )
})
