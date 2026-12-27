/**
 * Say how many secrets still stand in the Worker's store, in numbers only.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import type * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as HttpClient from "effect/http/HttpClient"

import { Redactor } from "@beep/agent-record-model/Redactor"
import { machineSecrets, makeRedactor } from "@beep/redaction/Redaction"

import type { PrivateModelsUnreadable, RebuildStopped, TransferStopped } from "./AgentRecordTool.errors.ts"
import { example } from "./Door.data.ts"
import { folders } from "./MachineRecord.command.ts"
import { readPrivateModels } from "./PrivateModels.task.ts"
import { countStoredKeys, storedKeysLines } from "./StoredKeys.task.ts"
import { urlOf } from "./Transfer.command.ts"
import { remote } from "./Transfer.task.ts"

/**
 * Read the store once and print how many secrets of each kind stand in it.
 *
 * **Details**
 *
 * It only lists and reads. No stored text, name or key is printed, and nothing is kept on this machine.
 *
 * **Gotchas**
 *
 * It stops before it reads where this machine has no list of private models, since it could not leave those sessions out.
 *
 * @category programs
 */
export const storedKeysCommand = Command.make(
  "stored-keys",
  {
    enrollment: Flag.String("enrollment").pipe(
      Flag.withDescription(
        "This machine's enrollment file, whose folder holds the list of private models (default ~/.config/agent-record/enrollment.json)"
      ),
      Flag.optional
    ),
    worker: Flag.String("worker").pipe(
      Flag.withDescription("Shared ingest Worker origin (default AGENT_RECORD_WORKER)"),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* ({
    enrollment,
    worker
  }): Effect.fn.Return<
    void,
    Config.ConfigError | ConfigProvider.SourceError | PrivateModelsUnreadable | RebuildStopped | TransferStopped,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  > {
    const where = yield* folders({ enrollment, data: O.none(), projects: O.none() })
    const models = yield* readPrivateModels(where.enrollment)
    const origin = O.isSome(worker) ? worker.value : yield* Config.String("AGENT_RECORD_WORKER")
    const url = yield* urlOf(origin)
    const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
    const { rebuild } = yield* remote({ url, credential }).pipe(
      Effect.updateService(HttpClient.HttpClient, HttpClient.retryTransient({ times: 3 }))
    )
    const secrets = yield* machineSecrets
    const stored = yield* countStoredKeys({ client: rebuild, models }).pipe(
      Effect.provideService(Redactor, makeRedactor({ machineSecrets: secrets }))
    )
    yield* Effect.forEach(storedKeysLines(stored), (line) => Console.log(line), {
      discard: true,
      concurrency: 1
    })
  })
).pipe(
  Command.withDescription(
    "Count the secrets that still stand in the Worker's store, by kind, and the lines nobody can read. It prints numbers only and writes nothing. The store is read with AGENT_RECORD_REBUILD"
  ),
  example({ does: "Reads the whole store once and prints the counts" })
)
