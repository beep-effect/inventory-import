/**
 * Scrub one capture from standard input and release the checked bundle on standard output.
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt, helpTreeCommand } from "@beep/cli-help/Mount"

import { captureCommand } from "./Capture.command.ts"
import { cleanupCommand } from "./Cleanup.command.ts"
import { clipCommand } from "./Clip.command.ts"
import { componentsCommand } from "./Components.command.ts"
import { introspectCommand } from "./Introspect.command.ts"
import { readManifestInput } from "./ManifestInput.task.ts"
import { operationsCommand } from "./Operations.command.ts"
import { recordCommand } from "./Record.command.ts"
import type { ScrubHit } from "./Scrub.schema.ts"
import { CaptureInput } from "./Scrub.schema.ts"
import { scrub } from "./Scrub.task.ts"
import { shapesCommand } from "./Shapes.command.ts"
import { stackCommand } from "./Stack.command.ts"
import { routesCommand, stateCommand } from "./State.command.ts"
import { Target } from "./Target.schema.ts"
import { testCommand } from "./Test.command.ts"
import { queryCommand, validateCommand } from "./Validate.command.ts"

const door = "bun run beep map"
const { example } = examplesAt(door)

const scrubCommand = Command.make(
  "scrub",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    manifest: Flag.String("manifest").pipe(
      Flag.withDescription("Verify and scrub the HAR and stream files listed by this capture manifest"),
      Flag.optional
    )
  },
  Effect.fn("Map.scrubCommand")(function* ({
    target,
    manifest
  }): Effect.fn.Return<
    void,
    string | S.SchemaError | PlatformError.PlatformError | ScrubHit,
    FileSystem.FileSystem | Path.Path | Stdio.Stdio
  > {
    const fs = yield* FileSystem.FileSystem
    const file = yield* fs.readFileString(target)
    const policy = yield* Target.FromJson.decodeEffect(file).pipe(Effect.mapError(() => "Invalid target file"))
    const stdio = yield* Stdio.Stdio
    const text = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
    const paths = yield* Path.Path
    const input = O.isSome(manifest)
      ? yield* readManifestInput({
          target: policy,
          targetDirectory: paths.dirname(paths.resolve(target)),
          manifestPath: manifest.value,
          inventory: text
        })
      : yield* CaptureInput.FromJson.decodeEffect(text).pipe(Effect.mapError(() => "Invalid capture input"))
    const bundle = yield* scrub(input)
    yield* Console.log(bundle)
  })
).pipe(
  Command.withDescription(
    'Read har, streams and secrets from stdin. With --manifest, read only {"secrets":[...]} from stdin and verify the saved files before printing the scrubbed bundle.'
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
    clipCommand,
    componentsCommand,
    introspectCommand,
    operationsCommand,
    queryCommand,
    recordCommand,
    routesCommand,
    scrubCommand,
    shapesCommand,
    stackCommand,
    stateCommand,
    testCommand,
    validateCommand,
    helpTreeCommand({ root: (): Command.Command.Any => mapCommand, door })
  ])
)
