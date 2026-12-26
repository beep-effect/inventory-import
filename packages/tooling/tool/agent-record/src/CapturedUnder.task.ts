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

import type { RepositoryName } from "@beep/agent-record-model/Common"
import { Manifest } from "@beep/agent-record-model/Evidence"

import { sessionOf } from "./SessionFile.rules.ts"

/**
 * The repository that the last capture of each session went under, of the runs in the outbox and those that were sent.
 *
 * **Gotchas**
 *
 * A manifest that cannot be read is passed over, so a session that only it names is not in the result.
 *
 * @category programs
 */
export const repositoriesCaptured = Effect.fn("agents.repositoriesCaptured")(function* (
  data: string
): Effect.fn.Return<HashMap.HashMap<string, RepositoryName>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const runs = yield* Effect.forEach(
    ["outbox", "sent"],
    (folder) =>
      fs.readDirectory(path.join(data, folder)).pipe(
        Effect.map(A.map((run) => ({ run, file: path.join(data, folder, run, "manifest.json") }))),
        Effect.orElseSucceed(() => [])
      ),
    { concurrency: 1 }
  )
  const manifests = yield* Effect.forEach(
    A.sort(
      A.flatten(runs),
      Order.mapInput(Order.String, ({ run }: { readonly run: string }) => run)
    ),
    ({ file }) => fs.readFileString(file).pipe(Effect.flatMap(Manifest.FromJson.decodeEffect), Effect.option),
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
