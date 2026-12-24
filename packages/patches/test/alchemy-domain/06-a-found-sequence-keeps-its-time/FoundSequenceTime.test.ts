/**
 * Checks that replay uses the clock from the sequence found by Verify. All commands in the sequence run at the
 * Unix epoch. Using the story’s default start instead writes day 20454 where the search recorded day zero.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"

import { Diaries, DiaryApi } from "./Diary.model.ts"

layer(NodeServices.layer)("a sequence the search found, of a model whose decide reads now", (it) => {
  it.effect(
    "runs as a story at the time the search ran it, and does what the search read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Verify.replayed(Diaries, {
        apis: [DiaryApi],
        story: Story.make(Diaries),
        source: new URL("./Diary.model.ts", import.meta.url),
        depth: 1,
        walks: { count: 0 }
      })
      const said = Verify.render(report)
      expect(report.undone, said).toEqual([])
      expect(Verify.verified(report), said).toBe(true)
      expect(report.runs, said).toContainEqual(
        expect.objectContaining({ of: "Diary.WriteEntry → EntryWritten", failure: undefined })
      )
    }),
    120_000
  )
})
