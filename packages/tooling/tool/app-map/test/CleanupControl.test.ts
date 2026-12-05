/**
 * Only a cleanup request for the live owner's exact policy reaches its journal.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"

import { CleanupReport, requestCleanup, serveCleanup } from "../src/CleanupControl.task.ts"
import { Target } from "../src/Target.schema.ts"

layer(NodeServices.layer)("cleanup session control", (it) => {
  it.effect("rejects another policy on the same journal and releases the socket when the owner exits", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const directory = yield* fs.makeTempDirectoryScoped({ directory: "/tmp", prefix: "app-map-owner-" })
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
          lock: paths.join(directory, "lock"),
          records: paths.join(directory, "records.json"),
          map: directory
        }
      })
      const report = CleanupReport.make({
        target: target.id,
        retained: [{ id: "edited", reason: "version-changed" }],
        pending: [],
        removed: ["clean"]
      })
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
          const answered = yield* requestCleanup(target)
          expect(answered).toEqual(report)
        })
      )
      expect(calls).toBe(1)
      expect((yield* Effect.result(requestCleanup(target)))._tag).toBe("Failure")
    }).pipe(Effect.scoped)
  )
})
