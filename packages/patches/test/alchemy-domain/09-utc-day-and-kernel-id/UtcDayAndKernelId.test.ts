/** The temporal and ID schema checks are read both symbolically and by the runtime. @packageDocumentation */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Match from "effect/Match"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Stamp } from "./Stamp.aggregate.ts"

const isProved = Match.type<Prove.Verdict>().pipe(
  Match.tag("Proved", () => true),
  Match.orElse(() => false)
)

layer(NodeServices.layer)("the UTC midnight and ASCII identifier proof", (it) => {
  it.effect(
    "proves schema preservation and agrees with the real command at midnight before the epoch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Stamp, { source: new URL("./Stamp.aggregate.ts", import.meta.url) })
      const rendered = Prove.render(report)
      expect(report.initial, rendered).toBe(true)
      expect(report.unread, rendered).toEqual([])
      expect(report.agreement.differs, rendered).toEqual([])
      expect(
        A.map(report.commands, ({ schema, accepted }) => [isProved(schema), accepted]),
        rendered
      ).toEqual([[true, true]])
      expect(
        A.flatMap(report.transitions, ({ commands }) => A.map(commands, ({ verdict }) => isProved(verdict))),
        rendered
      ).toEqual([true, true, true])
    })
  )
})
