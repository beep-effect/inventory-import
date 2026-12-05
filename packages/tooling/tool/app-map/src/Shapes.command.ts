/**
 * `map shapes`: the JSON Schemas, Effect Schemas and OpenAPI document of a saved, scrubbed capture, written to the
 * target's map folder.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt } from "@beep/cli-help/Mount"

import type { ShapeInference } from "./ShapeInference.service.ts"
import type { ShapeInferenceFailed, ShapeRefused } from "./Shapes.schema.ts"
import { ShapesReport } from "./Shapes.schema.ts"
import { writeShapes } from "./Shapes.task.ts"
import { Target } from "./Target.schema.ts"

const { example } = examplesAt("bun run beep map")

/**
 * Infer and write the shapes of one scrubbed capture.
 *
 * @category programs
 */
export const shapesCommand = Command.make(
  "shapes",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    capture: Flag.String("capture").pipe(
      Flag.withDescription("Path to a scrubbed HTTP archive, or to the bundle map scrub printed")
    )
  },
  Effect.fn("Map.shapesCommand")(function* ({
    target,
    capture
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | ShapeRefused | ShapeInferenceFailed,
    ShapeInference | FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const file = yield* fs.readFileString(target)
    const policy = yield* S.decodeEffect(S.fromJsonString(Target))(file).pipe(
      Effect.mapError(() => "Invalid target file")
    )
    const text = yield* fs.readFileString(capture)
    const report = yield* writeShapes({
      target: policy,
      targetDirectory: paths.dirname(paths.resolve(target)),
      capture: text
    })
    const encoded = yield* S.encodeEffect(S.fromJsonString(ShapesReport))(report)
    yield* Console.log(encoded)
  })
).pipe(
  Command.withDescription(
    "Write a JSON Schema and an Effect v4 Schema module for each route's JSON bodies on the API host, and an OpenAPI document for its HTTP routes, to the target's map folder."
  ),
  example({
    words: "--target <file> --capture <scrubbed.har>",
    does: "Writes the shapes of a scrubbed capture to the target's map folder and prints what it wrote"
  })
)
