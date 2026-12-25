/**
 * Set up or refresh this machine's copy of a store's list of erased sessions.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { TransferStopped } from "./AgentRecordTool.errors.ts"
import { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { examples } from "./Door.data.ts"
import { SecretReference } from "./RefusedSessions.schema.ts"
import { adoptRefusals, pullRefusals } from "./RefusedSessions.task.ts"
import { urlOf } from "./Transfer.command.ts"

/**
 * Read a store's list of erased sessions and keep a private copy on this machine.
 *
 * **Details**
 *
 * It prints a count and a time. It never prints which sessions are on the list.
 *
 * @category programs
 */
export const refusedCommand = Command.make(
  "refused",
  {
    worker: Flag.String("worker").pipe(Flag.withDescription("Origin of the ingest Worker whose store erased them")),
    reference: Flag.String("reference").pipe(
      Flag.withDescription("Where the list is, as op://vault/item/field; needed once on each machine"),
      Flag.withSchema(SecretReference),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    Config.ConfigError | PlatformError.PlatformError | RefusalsStopped | TransferStopped,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const url = yield* urlOf(args.worker)
    const found = yield* O.match(args.reference, {
      onNone: () => pullRefusals(url),
      onSome: (reference) => Effect.asSome(adoptRefusals({ url, reference }))
    })
    const list = yield* Effect.fromOption(found, () =>
      RefusalsStopped.make({ reason: "No list of erased sessions is set up here. Give its place with --reference." })
    )
    const count = list.entries.length
    yield* Console.log(
      `${count} session${count === 1 ? "" : "s"} refused, list written ${DateTime.formatIso(list.writtenAt)}.`
    )
  })
).pipe(
  Command.withDescription("Read the private list of a store's erased sessions, which this machine then leaves out"),
  examples([
    {
      words: "--worker https://ingest.example.org --reference op://Vault/item/field",
      does: "Sets this machine up to read the store's list"
    },
    { words: "--worker https://ingest.example.org", does: "Reads the list again from the place already set up" }
  ])
)
