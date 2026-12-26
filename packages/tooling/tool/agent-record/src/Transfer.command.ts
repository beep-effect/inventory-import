/**
 * The administrator credential enters enrollment only through redacted configuration.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { examples } from "./Door.data.ts"
import { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { readReference } from "./OnePassword.task.ts"
import { sayPrivateModelsMissing } from "./PrivateModels.task.ts"
import { heldRefusals, pullRefusals } from "./RefusedSessions.task.ts"
import { enroll, send } from "./Transfer.task.ts"

const enrollment = Flag.String("enrollment").pipe(
  Flag.withDescription("Enrollment file (default ~/.config/agent-record/enrollment.json)"),
  Flag.optional
)
const token = Flag.String("token-file").pipe(
  Flag.withDescription("Location of the machine's private writer token (default ~/.config/agent-record/token)"),
  Flag.optional
)
const worker = Flag.String("worker").pipe(
  Flag.withDescription(
    "Origin of the ingest Worker (HTTPS, or loopback for local work); defaults to the enrollment's worker"
  ),
  Flag.optional
)

const files = Effect.fn("agents.transferFiles")(function* (args: {
  readonly enrollment: O.Option<string>
  readonly token: O.Option<string>
}): Effect.fn.Return<
  { readonly tokenFile: string; readonly enrollmentFile: string; readonly data: string },
  Config.ConfigError,
  Path.Path
> {
  const path = yield* Path.Path
  const home = yield* Config.String("HOME")
  const config = path.join(home, ".config", "agent-record")
  return {
    tokenFile: O.getOrElse(args.token, () => path.join(config, "token")),
    enrollmentFile: O.getOrElse(args.enrollment, () => path.join(config, "enrollment.json")),
    data: path.join(home, ".local", "share", "agent-record")
  }
})
/** The value read as a URL, when it is one. */
const parsedUrl = (value: string | undefined): O.Option<URL> =>
  value !== undefined && URL.canParse(value) ? O.some(new URL(value)) : O.none()
/** The loopback hosts a plain-HTTP Worker origin may name, for local work. */
const loopbackHosts = ["127.0.0.1", "localhost", "[::1]"]
/** Whether a URL is plain HTTP to this machine's loopback. */
const isLoopbackHttp = (url: URL): boolean => url.protocol === "http:" && A.contains(loopbackHosts, url.hostname)
/** Whether the URL is an HTTPS or loopback origin written exactly as given, with no path. */
const isTransferOrigin = ({ url, value }: { readonly url: URL; readonly value: string | undefined }): boolean =>
  (url.protocol === "https:" || isLoopbackHttp(url)) && url.origin === value
/**
 * Validate an origin before attaching a private credential.
 *
 * @category predicates
 */
export const urlOf = (value: string | undefined) =>
  pipe(
    parsedUrl(value),
    O.filter((url) => isTransferOrigin({ url, value })),
    O.match({
      onNone: () =>
        Effect.fail(
          TransferStopped.make({ reason: "Give the Worker HTTPS origin with --worker or in the enrollment." })
        ),
      onSome: (url) => Effect.succeed(url.origin)
    })
  )
/** The Worker origin the enrollment file saved; a stop with the reason given when the file cannot be read as one. */
const savedWorker: {
  (reason: string): (file: string) => Effect.Effect<string | undefined, TransferStopped, FileSystem.FileSystem>
  (file: string, reason: string): Effect.Effect<string | undefined, TransferStopped, FileSystem.FileSystem>
} = dual(2, (file: string, reason: string): Effect.Effect<string | undefined, TransferStopped, FileSystem.FileSystem> =>
  FileSystem.FileSystem.pipe(
    Effect.flatMap((fs) => fs.readFileString(file)),
    Effect.flatMap(LocalEnrollment.FromJson.decodeEffect),
    Effect.mapBoth({ onSuccess: (local) => local.worker, onFailure: () => TransferStopped.make({ reason }) })
  )
)

type CommandError = Config.ConfigError | PlatformError.PlatformError | TransferStopped
type Services = FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | ChildProcessSpawner.ChildProcessSpawner

const resolveAdmin = Effect.fn("agents.resolveAdmin")(function* (
  configured: Redacted.Redacted<string>
): Effect.fn.Return<
  Redacted.Redacted<string>,
  TransferStopped | PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner
> {
  const reference = Redacted.value(configured)
  if (!Str.startsWith("op://")(reference)) return configured
  const secret = yield* readReference({ reference })
  return yield* O.match(secret, {
    onNone: () => Effect.fail(TransferStopped.make({ reason: "The op shim could not resolve AGENT_RECORD_ADMIN." })),
    onSome: (value) => Effect.succeed(Redacted.make(value))
  })
})

/**
 * Enroll one machine and the clones whose sessions it captures.
 *
 * @category programs
 */
export const enrollCommand = Command.make(
  "enroll",
  {
    enrollment,
    token,
    worker,
    person: Flag.String("person").pipe(Flag.withDescription("The person's GitHub login")),
    machine: Flag.String("machine").pipe(Flag.withDescription("The enrolled machine name")),
    repositories: Flag.String("repository").pipe(
      Flag.withDescription("An owner/name=/absolute/clone pair; repeat for every clone"),
      Flag.atLeast(1)
    )
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<void, CommandError, Services> {
    const locations = yield* files(args)
    const repositories = yield* Effect.forEach(
      args.repositories,
      (pair) => {
        const at = O.getOrElse(Str.indexOf("=")(pair), () => -1)
        return at > 0
          ? Effect.succeed({ repository: Str.slice(0, at)(pair), clone: Str.slice(at + 1)(pair) })
          : Effect.fail(TransferStopped.make({ reason: "Use owner/name=/absolute/clone for each repository." }))
      },
      { concurrency: 1 }
    )
    const fallback = O.isNone(args.worker)
      ? yield* savedWorker(locations.enrollmentFile, "Give --worker for the first enrollment.")
      : undefined
    const url = yield* args.worker.pipe(
      O.getOrElse(() => fallback),
      urlOf
    )
    const local = yield* LocalEnrollment.decodeUnknownEffect({
      person: args.person,
      machine: args.machine,
      worker: url,
      repositories: groupClones(repositories)
    }).pipe(Effect.mapError(() => TransferStopped.make({ reason: "Invalid person, machine or repository clone." })))
    const configured = yield* Config.Redacted("AGENT_RECORD_ADMIN")
    const admin = yield* resolveAdmin(configured)
    yield* enroll({ ...locations, url, local, admin })
    yield* Console.log("The machine is enrolled.")
    yield* sayPrivateModelsMissing(locations.enrollmentFile)
  })
).pipe(
  Command.withDescription(
    "Issue a writer credential using AGENT_RECORD_ADMIN (an op:// reference or injected secret) and save this machine's repository list"
  ),
  examples([
    {
      words:
        "--person octocat --machine laptop --repository octocat/example=/home/me/example --worker https://ingest.example.org",
      does: "Enrolls one repository and saves the writer credential privately"
    },
    {
      words:
        "--enrollment /home/me/record/enrollment.json --token-file /home/me/record/token --person octocat --machine laptop --repository octocat/example=/home/me/example --worker https://ingest.example.org",
      does: "Writes both enrollment files at the given locations"
    }
  ])
)

const groupClones = (pairs: ReadonlyArray<{ readonly repository: string; readonly clone: string }>) =>
  R.collect(
    A.groupBy(pairs, (pair) => pair.repository),
    (repository, items) => ({
      repository,
      clones: A.map(items, (item) => item.clone)
    })
  )

/**
 * How long a sending goes by the list that it read. A long queue asks before every run.
 *
 * @category constants
 */
export const listKeptFor = Duration.minutes(1)

/** The store's list for a sending, read again only when the last reading is too old. */
const sendingRefusals = (url: string) =>
  pullRefusals(url).pipe(
    Effect.catchTag("RefusalsStopped", ({ reason }) =>
      Effect.fail(TransferStopped.make({ reason: `${reason} The runs not sent yet stay in the outbox.` }))
    ),
    Effect.cachedWithTTL(listKeptFor)
  )

const quantity = (count: number) => (unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`

/**
 * Send queued capture runs.
 *
 * @category programs
 */
export const sendCommand = Command.make(
  "send",
  {
    enrollment,
    token,
    worker,
    data: Flag.String("data").pipe(
      Flag.withDescription("Folder holding outbox and sent (default ~/.local/share/agent-record)"),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<void, CommandError | RefusalsStopped, Services> {
    const locations = yield* files(args)
    const given = yield* O.match(args.worker, {
      onSome: Effect.succeed,
      onNone: () =>
        savedWorker(locations.enrollmentFile, "Unable to read the enrollment; give --worker or check the enrollment.")
    })
    const url = yield* urlOf(given)
    const copy = yield* heldRefusals(url)
    if (O.isNone(copy))
      yield* Console.log(
        "No list of erased sessions is set up for this store, so none is left out. See agents refused."
      )
    const refusals = yield* sendingRefusals(url)
    const summary = yield* send({ ...locations, url, data: O.getOrElse(args.data, () => locations.data), refusals })
    yield* Console.log(
      `Sent ${quantity(summary.runs)("run")}, ${quantity(summary.objects)("object")}, ${quantity(summary.bytes)("byte")}.`
    )
    if (O.isSome(summary.heldUntil))
      yield* Console.log(
        `An erase holds the queue until ${DateTime.formatIso(summary.heldUntil.value)} at the latest. The runs left wait for the next sending.`
      )
  })
).pipe(
  Command.withDescription(
    "Send queued runs oldest first, archive each acknowledged run, and take erased sessions out of that archive"
  ),
  examples([
    {
      words: "--enrollment /home/me/record/enrollment.json --token-file /home/me/record/token --data /home/me/record",
      does: "Sends queued runs using the saved enrollment and writer token"
    },
    {
      words: "--worker https://ingest.example.org",
      does: "Sends to the given Worker using the default token and data folder"
    }
  ])
)
