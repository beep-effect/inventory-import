/**
 * Only a cleanup request for the live owner's exact policy reaches its journal.
 * @packageDocumentation
 */

import * as Fs from "node:fs/promises"
import * as Path from "node:path"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { requestCleanup, serveCleanup } from "../src/CleanupControl.task.ts"
import { Target } from "../src/Target.schema.ts"

layer(NodeServices.layer)("cleanup session control", (it) => {
  it.effect("rejects another policy on the same journal and releases the socket when the owner exits", () =>
    Effect.gen(function* () {
      const directory = yield* Effect.acquireRelease(
        Effect.promise(() => Fs.mkdtemp("/tmp/app-map-owner-")),
        (dir) => Effect.promise(() => Fs.rm(dir, { recursive: true, force: true }))
      )
      const target = Target.make({
        id: "fixture",
        apiHost: "fixture.test",
        hosts: ["fixture.test"],
        denyPaths: [],
        graphqlPaths: [],
        rules: [],
        prefix: "Fixture1-",
        components: [],
        secrets: [],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
        folders: {
          raw: directory,
          lock: Path.join(directory, "lock"),
          records: Path.join(directory, "records.json"),
          map: directory
        }
      })
      const report = {
        target: target.id,
        retained: [{ id: "edited", reason: "version-changed" }],
        pending: [],
        removed: ["clean"]
      }
      let calls = 0
      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* serveCleanup(
            target,
            Effect.sync(() => {
              calls++
              return report
            })
          )
          const other = Target.make({ ...target, prefix: "Another1-" })
          expect((yield* Effect.result(requestCleanup(other)))._tag).toBe("Failure")
          expect(calls).toBe(0)
          expect(yield* requestCleanup(target)).toEqual(report)
        })
      )
      expect(calls).toBe(1)
      expect((yield* Effect.result(requestCleanup(target)))._tag).toBe("Failure")
    }).pipe(Effect.scoped)
  )
})
