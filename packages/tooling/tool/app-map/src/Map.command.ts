/**
 * Scrub one capture from standard input and release the checked bundle on standard output.
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt, helpTreeCommand } from "@beep/cli-help/Mount"

import { captureCommand } from "./Capture.command.ts"
import { cleanupCommand } from "./Cleanup.command.ts"
import type { ScrubHit } from "./Scrub.schema.ts"
import { CaptureInput } from "./Scrub.schema.ts"
import { scrub } from "./Scrub.task.ts"
import { Target } from "./Target.schema.ts"

const door = "bun run beep map"
const { example } = examplesAt(door)

const scrubCommand = Command.make(
  "scrub",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file"))
  },
  Effect.fn("Map.scrubCommand")(function* ({
    target
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | ScrubHit,
    FileSystem.FileSystem | Stdio.Stdio
  > {
    const fs = yield* FileSystem.FileSystem
    const file = yield* fs.readFileString(target)
    yield* S.decodeEffect(S.fromJsonString(Target))(file).pipe(Effect.mapError(() => "Invalid target file"))
    const stdio = yield* Stdio.Stdio
    const text = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
    const input = yield* S.decodeEffect(S.fromJsonString(CaptureInput))(text).pipe(
      Effect.mapError(() => "Invalid capture input")
    )
    const bundle = yield* scrub(input)
    yield* Console.log(bundle)
  })
).pipe(
  Command.withDescription(
    "Read a JSON object with har, streams and secrets from stdin. Print the checked bundle only after every file passes."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory.json",
    does: "Reads the inventory capture from standard input and prints its scrubbed files"
  })
)

/** The package CLI forwarded by beep.
 * @category programs
 */
export const mapCommand = Command.make("map").pipe(
  Command.withDescription("Guard application mapping requests and scrub captures"),
  example({ words: "--help", does: "Lists the mapping commands" }),
  Command.withSubcommands([
    captureCommand,
    cleanupCommand,
    scrubCommand,
    helpTreeCommand({ root: (): Command.Command.Any => mapCommand, door })
  ])
)
