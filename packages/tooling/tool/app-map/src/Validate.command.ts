/**
 * `map validate` and `map query`: keep the target's map store whole, and question it with DuckDB SQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt } from "@beep/cli-help/Mount"

import { MapStore } from "./MapStore.service.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import { SecretReader } from "./SecretReader.service.ts"
import { StoreError, StoreInvalid, StoreValidation } from "./Store.schema.ts"
import { StoreQuery } from "./StoreQuery.service.ts"
import { readTarget } from "./TargetFile.task.ts"
import { validateStore } from "./Validate.task.ts"

const { example } = examplesAt("bun run beep map")

const targetFlag = Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file"))

const target = (file: string) =>
  readTarget(file).pipe(Effect.mapError(() => StoreError.make({ message: `Could not read the target ${file}` })))

/**
 * Check the target's map store, then rebuild its tables and its capture manifest.
 *
 * @category programs
 */
export const validateCommand = Command.make(
  "validate",
  {
    target: targetFlag,
    repository: Flag.String("repository").pipe(
      Flag.withDescription("The repository whose tracked files are checked; by default the current folder's"),
      Flag.optional
    )
  },
  Effect.fn("Map.validateCommand")(function* (input): Effect.fn.Return<
    void,
    StoreError | StoreInvalid,
    MapStore | SecretReader | FileSystem.FileSystem | Path.Path
  > {
    const read = yield* target(input.target)
    const report = yield* validateStore({
      ...read,
      repository: O.getOrElse(input.repository, () => ".")
    })
    const printed = yield* StoreValidation.FromJson.encodeEffect(report).pipe(
      Effect.mapError(() => StoreError.make({ message: "Could not print the report" }))
    )
    yield* Console.log(printed)
    if (A.isReadonlyArrayNonEmpty(report.findings))
      return yield* StoreInvalid.make({ findings: report.findings.length })
  })
).pipe(
  Command.withDescription(
    "Check the target's map store: every file is a part a map command writes and decodes with its schema; no HAR, trace, video, screenshot, clip, session file or browser profile sits in it; no HAR, trace, video, session file or browser profile is among the repository's tracked files outside a fixture folder; no raw file it names is inside a repository; and no value of the target's secrets is in it. When nothing is found, rebuilds the tables (tables/*.json) and writes the capture manifest (manifest.json). Prints the report; fails when it lists a finding. Sends no request."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory.json",
    does: "Checks the own app's map store and rebuilds its tables and manifest"
  }),
  Command.provide(Layer.mergeAll(MapStore.layer, SecretReader.layerOp))
)

/**
 * Run one DuckDB SQL statement over the tables `map validate` rebuilt.
 *
 * @category programs
 */
export const queryCommand = Command.make(
  "query",
  {
    target: targetFlag,
    sql: Flag.String("sql").pipe(
      Flag.withDescription(
        "One DuckDB SQL statement over the tables states, transitions, components, operations and shapes"
      )
    )
  },
  Effect.fn("Map.queryCommand")(function* (input): Effect.fn.Return<
    void,
    StoreError,
    StoreQuery | FileSystem.FileSystem | Path.Path
  > {
    const read = yield* target(input.target)
    const paths = yield* Path.Path
    const folder = yield* externalDirectory({
      raw: read.target.folders.map,
      targetDirectory: read.targetDirectory
    }).pipe(
      Effect.mapError(() =>
        StoreError.make({ message: "The target's map folder must be outside every Git repository" })
      )
    )
    const query = yield* StoreQuery
    const rows = yield* query.query({ tables: paths.join(folder, "tables"), sql: input.sql })
    yield* Console.log(rows)
  })
).pipe(
  Command.withDescription(
    "Run one DuckDB SQL statement over the map store's tables (states, transitions, components, operations, shapes) and print the rows as JSON. The tables are those map validate last rebuilt; the statement can read no file and write none. Sends no request."
  ),
  example({
    words: '--target <file> --sql "select route, count(*) n from states group by route order by n desc"',
    does: "Counts the walk's states on each route"
  }),
  Command.provide(StoreQuery.layer)
)
