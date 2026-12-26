/**
 * Give one stored Claude Code session back as files, from the Worker's store or from a capture folder.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import type * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as Digest from "effect/crypto/Digest"
import * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Redactor } from "@beep/agent-record-model/Redactor"
import { machineSecrets, makeRedactor } from "@beep/redaction/Redaction"

import type { TransferStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped, RefusalsStopped, RestoreStopped } from "./AgentRecordTool.errors.ts"
import { examples } from "./Door.data.ts"
import { fetchEvidence, keptEvidenceFolder } from "./KeptEvidence.task.ts"
import { folders, readEnrollment } from "./MachineRecord.command.ts"
import type { Sender } from "./Rebuild.task.ts"
import type { LeftOut } from "./RefusedSessions.rules.ts"
import { namesSession } from "./RefusedSessions.rules.ts"
import { everyHeldRefusal, pullRefusals } from "./RefusedSessions.task.ts"
import { restoreSession } from "./Restore.task.ts"
import { hasFault, restoredLines } from "./RestoredFile.rules.ts"
import { unheldStore } from "./SharedRebuild.task.ts"
import { urlOf } from "./Transfer.command.ts"
import { remote } from "./Transfer.task.ts"

type Failure =
  | ConfigProvider.SourceError
  | Config.ConfigError
  | PlatformError.PlatformError
  | RebuildStopped
  | RefusalsStopped
  | RestoreStopped
  | TransferStopped

/** Where the stored evidence is on this machine, who sent each run of it, and what an erase refuses. */
interface Evidence {
  readonly data: string
  readonly senders?: HashMap.HashMap<string, Sender>
  readonly refused?: LeftOut
}

const unreadAt = (where: string) =>
  RebuildStopped.make({ reason: `The store could not be read at ${where}. Nothing was written. Run this again.` })

const noList = RefusalsStopped.make({
  reason:
    "No list of erased sessions is set up here for that store, so an erased one could come back. Nothing was written. " +
    "Set the list up with `agents refused` and --reference first."
})

/** What a capture folder of this machine holds, unless the session is erased. A folder names no store to ask. */
const local = Effect.fn("agents.localEvidence")(function* (input: {
  readonly data: string
  readonly session: string
}): Effect.fn.Return<Evidence, Failure, FileSystem.FileSystem | Path.Path> {
  const { data, session } = input
  const erased = yield* everyHeldRefusal()
  if (namesSession(erased)({ harness: "ClaudeCode", sessionId: session }))
    return yield* RestoreStopped.make({ reason: "That session was erased from a store. Nothing was written." })
  return { data }
})

/** The name this machine captures under, or nothing when its enrollment cannot be read. */
const ownName = Effect.fn("agents.ownName")(function* (
  enrollment: O.Option<string>
): Effect.fn.Return<O.Option<Sender>, Config.ConfigError, FileSystem.FileSystem | Path.Path> {
  const where = yield* folders({ enrollment, data: O.none(), projects: O.none() })
  return yield* readEnrollment(where.enrollment).pipe(Effect.option)
})

/** The store's list of erased sessions as it is now. A session that an older list lacks would come back in plain text. */
const newestRefusals = Effect.fn("agents.newestRefusals")(function* (
  url: string
): Effect.fn.Return<LeftOut, Failure, FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner> {
  const list = yield* pullRefusals(url).pipe(
    Effect.catchTag("RefusalsStopped", ({ reason }) =>
      Effect.fail(RefusalsStopped.make({ reason: `${reason} Nothing was written.` }))
    )
  )
  if (O.isNone(list)) return yield* noList
  return list.value
})

/** Fetch what the Worker's store holds, but none of it while an erase is at work there. */
const fetched = Effect.fn("agents.restoreEvidence")(function* (
  worker: O.Option<string>
): Effect.fn.Return<
  Evidence,
  Failure,
  | FileSystem.FileSystem
  | Path.Path
  | Digest.Digest
  | Scope.Scope
  | HttpClient.HttpClient
  | ChildProcessSpawner.ChildProcessSpawner
> {
  const origin = O.isSome(worker) ? worker.value : yield* Config.String("AGENT_RECORD_WORKER")
  const url = yield* urlOf(origin)
  // Asked before the long fetch, which is of no use without the list, and again after it, since an erase can come between.
  yield* newestRefusals(url)
  const unheld = yield* unheldStore(url)
  yield* unheld
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const store = yield* remote({ url, credential }).pipe(
    Effect.updateService(HttpClient.HttpClient, HttpClient.retryTransient({ times: 3 }))
  )
  const kept = yield* keptEvidenceFolder(url)
  const { directory, objects } = yield* fetchEvidence({ client: store.rebuild, kept, stopped: unreadAt })
  const refused = yield* newestRefusals(url)
  return {
    data: directory,
    senders: HashMap.fromIterable(
      A.map(objects, ({ folder, person, machine }) => [folder, { person, machine }] as const)
    ),
    refused
  }
})

/**
 * Write one stored session into a new folder, and say of each file whether it is still what the original says.
 *
 * **Details**
 *
 * It fails after it has said what it found when a file is not whole or differs, or when the store holds something that
 * nobody can read and that may be of the session, so that a script notices.
 *
 * **Gotchas**
 *
 * The files hold a transcript in plain text. The folder is for this person alone, and removing it is theirs to do.
 *
 * @category programs
 */
export const restoreCommand = Command.make(
  "restore",
  {
    session: Argument.String("session").pipe(Argument.withDescription("The exact ID of a Claude Code session")),
    to: Flag.String("to").pipe(Flag.withDescription("The folder to make for its files. It must not exist yet")),
    data: Flag.String("data").pipe(
      Flag.withDescription(
        "Read a local capture directory and not the Worker's store. A session on a list of erased ones that this machine holds is refused. Without any list here, none is"
      ),
      Flag.optional
    ),
    enrollment: Flag.String("enrollment").pipe(
      Flag.withDescription(
        "This machine's enrollment file, whose name says which captures are its own to compare (default ~/.config/agent-record/enrollment.json)"
      ),
      Flag.optional
    ),
    worker: Flag.String("worker").pipe(
      Flag.withDescription("Shared ingest Worker origin (default AGENT_RECORD_WORKER)"),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* ({
    data,
    enrollment,
    session,
    to,
    worker
  }): Effect.fn.Return<
    void,
    Failure,
    | FileSystem.FileSystem
    | Path.Path
    | Digest.Digest
    | Scope.Scope
    | HttpClient.HttpClient
    | ChildProcessSpawner.ChildProcessSpawner
  > {
    if (O.isSome(data) && O.isSome(worker))
      return yield* RestoreStopped.make({ reason: "Choose either --worker or --data." })
    const evidence: Evidence = O.isSome(data) ? yield* local({ data: data.value, session }) : yield* fetched(worker)
    const own = yield* ownName(enrollment)
    const secrets = yield* machineSecrets
    const redactor = makeRedactor({ machineSecrets: secrets })
    const restored = yield* restoreSession({ ...evidence, own, sessionId: session, to }).pipe(
      Effect.provideService(Redactor, redactor)
    )
    yield* Effect.forEach(restoredLines({ ...restored, to }), (line) => Console.log(line), {
      discard: true,
      concurrency: 1
    })
    if (hasFault(restored))
      return yield* RestoreStopped.make({
        reason: "The session did not come back whole, or nobody can tell. The lines above say where."
      })
  }, Effect.scoped)
).pipe(
  Command.withDescription(
    "Write one stored Claude Code session into a new folder, with its sub-agents' files, and compare each file with its original where this machine captured it. The store is read with AGENT_RECORD_REBUILD"
  ),
  examples([
    {
      words: "0b9e7c52-5f0e-4a53-9a55-2f1f4f7c1d11 --to /tmp/restored",
      does: "Reads the Worker's store and writes the session's files under /tmp/restored"
    },
    {
      words: "0b9e7c52-5f0e-4a53-9a55-2f1f4f7c1d11 --to /tmp/restored --data /tmp/record",
      does: "Reads a capture directory of this machine"
    }
  ])
)
