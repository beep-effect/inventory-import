/**
 * Only a cleanup request for the live owner's exact policy reaches its journal.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import { CleanupReport, requestCleanup, serveCleanup } from "../src/CleanupControl.task.ts"
import type { RecordJournalError } from "../src/RecordJournal.service.ts"
import { Target } from "../src/Target.schema.ts"

layer(NodeServices.layer)("cleanup session control", (it) => {
  it.effect(
    "rejects another policy on the same journal and releases the socket when the owner exits",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | RecordJournalError | PlatformError.PlatformError | CleanupReport,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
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
          yield* serveCleanup({
            target,
            clean: Effect.sync(() => {
              calls++
              return report
            })
          })
          const other = Target.make(Struct.assign(target, { prefix: "Another1-" }))
          // The owner refuses another policy: the request fails, so flipping it succeeds.
          yield* Effect.flip(requestCleanup(other))
          expect(calls).toBe(0)
          const answered = yield* requestCleanup(target)
          expect(answered).toEqual(report)
        })
      )
      expect(calls).toBe(1)
      yield* Effect.flip(requestCleanup(target))
    }, Effect.scoped)
  )
})
