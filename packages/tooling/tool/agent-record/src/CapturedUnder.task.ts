/**
 * The repository that each session was captured under, by the manifests of the runs that are still on this machine.
 *
 * **Details**
 *
 * It answers where nothing was learnt of a session: that a session goes on under another repository would split it in two.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"

import type { RepositoryName } from "@beep/agent-record-model/Common"
import { Manifest } from "@beep/agent-record-model/Evidence"

import { sessionOf } from "./SessionFile.rules.ts"

/** Where the runs of this machine lie: those that wait to be sent, and those that were sent. */
const places = ["outbox", "sent"] as const

/** The folder of each run in one of the places. */
const runsIn = Effect.fnUntraced(function* ({
  data,
  place
}: {
  readonly data: string
  readonly place: string
}): Effect.fn.Return<
  ReadonlyArray<{ readonly run: string; readonly folder: string }>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* fs.readDirectory(path.join(data, place)).pipe(
    Effect.map(A.map((run) => ({ run, folder: path.join(data, place, run) }))),
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed([]))
  )
})

/**
 * The folder of each run that is still on this machine, whether it waits to be sent or was sent
 *
 * @category programs
 */
export const runFolders = Effect.fn("agents.runFolders")(function* (
  data: string
): Effect.fn.Return<
  ReadonlyArray<{ readonly run: string; readonly folder: string }>,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> {
  const runs = yield* Effect.forEach(places, (place) => runsIn({ data, place }), { concurrency: 1 })
  return A.flatten(runs)
})

/**
 * The repository that the last capture of each session went under, of the runs in the outbox and those that were sent.
 *
 * **Gotchas**
 *
 * A manifest that cannot be read is passed over, and so is one of the two places. A session that only it names is not in
 * the result, and what the rest say still is.
 *
 * @category programs
 */
export const repositoriesCaptured = Effect.fn("agents.repositoriesCaptured")(function* (
  data: string
): Effect.fn.Return<HashMap.HashMap<string, RepositoryName>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const runs = yield* Effect.forEach(places, (place) => runsIn({ data, place }).pipe(Effect.orElseSucceed(() => [])), {
    concurrency: 1
  })
  const manifests = yield* Effect.forEach(
    A.sort(
      A.flatten(runs),
      Order.mapInput(Order.String, ({ run }: { readonly run: string }) => run)
    ),
    ({ folder }) =>
      fs
        .readFileString(path.join(folder, "manifest.json"))
        .pipe(Effect.flatMap(Manifest.FromJson.decodeEffect), Effect.option),
    { concurrency: 1 }
  )
  return HashMap.fromIterable(
    A.flatMap(A.getSomes(manifests), ({ segments }) =>
      A.flatMap(segments, ({ source, file }) =>
        source.harness === "ClaudeCode"
          ? sessionOf({ harness: source.harness, file }).pipe(
              O.map((session) => [session, source.repository] as const),
              O.toArray
            )
          : []
      )
    )
  )
})
