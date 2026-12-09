/**
 * `bun run beep cache`: this machine's place in the shared turbo cache. `enroll` writes the machine's file once,
 * after the Worker accepts its token; `status` prints what a run here would do with the cache and why; `probe` stores
 * a few bytes on the Worker and reads them back, with no turbo task. None prints a token.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Random from "effect/Random"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"
import {
  CacheEnrollment,
  CacheEnrollmentJson,
  defaultCacheApi,
  defaultCacheTeam,
  enrollmentFaultsOf
} from "./CacheEnrollment.schema.ts"
import type { WorkerAnswer } from "./CacheWorker.schema.ts"
import { WorkerCall, refusalCodeOf } from "./CacheWorker.schema.ts"
import { CacheWorker } from "./CacheWorker.service.ts"
import { SettingsChoice, referenceOf, settingsOf, unreadWhy } from "./TurboCache.rules.ts"
import type { CacheInputs, RuntimePin } from "./TurboCache.schema.ts"
import { CachePlan, MachineFile, TokenReading, cacheLine, driftWords, onPin } from "./TurboCache.schema.ts"
import { TurboCache } from "./TurboCache.service.ts"

/** A refusal of `enroll`, which writes nothing. */
const refused = (input: { readonly path: string; readonly why: string }) =>
  RepoError.make({ path: input.path, message: `${input.why} Nothing was written.` })

/**
 * Enrolls this machine: checks the reference, reads the token and asks the Worker whether it accepts it for the team,
 * and only then writes the machine's file (mode 0600) and says where.
 *
 * @category programs
 */
export const cacheEnroll = Effect.fn("Cache.enroll")(function* (flags: {
  readonly principal: string
  readonly token: string
  readonly api: string
  readonly team: string
}): Effect.fn.Return<void, RepoError | S.SchemaError, TurboCache | CacheWorker | FileSystem.FileSystem | Path.Path> {
  const fields = { api: flags.api, team: flags.team, principal: flags.principal, reference: flags.token }
  // Fixed words naming each flag and what it must hold, never what it holds: a token given in place of its
  // reference is not printed back.
  const faults = enrollmentFaultsOf(fields)
  if (A.isReadonlyArrayNonEmpty(faults))
    return yield* refused({
      path: "cache enroll",
      why: `The enrollment was refused: ${A.join(
        A.map(faults, ({ key, words }) => `--${key === "reference" ? "token" : key} ${words}`),
        "; "
      )}.`
    })
  const enrollment = yield* S.decodeEffect(CacheEnrollment)(fields).pipe(
    Effect.mapError(() => refused({ path: "cache enroll", why: "The enrollment was refused." }))
  )
  const cache = yield* TurboCache
  // The file's place comes from the environment alone, so enrolling works whatever CI says.
  const where = yield* cache.machineFile
  if (O.isNone(where))
    return yield* refused({
      path: "HOME",
      why: "Neither XDG_CONFIG_HOME nor HOME is set, so the machine's file has no place."
    })
  const reading = yield* cache.readToken(enrollment.reference)
  if (!TokenReading.guards.Read(reading))
    return yield* refused({
      path: enrollment.reference,
      why: `The token could not be read from ${enrollment.reference} (${unreadWhy(reading)}).`
    })
  const worker = yield* CacheWorker
  const answer = yield* worker.status(
    WorkerCall.make({ api: enrollment.api, team: enrollment.team, token: reading.token })
  )
  if (answer.status !== 200)
    return yield* refused({
      path: enrollment.api,
      why: `The cache Worker refused the token for team ${enrollment.team}: GET /v8/artifacts/status answered ${answer.status}.`
    })
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const text = yield* S.encodeEffect(CacheEnrollmentJson)(enrollment)
  yield* fs.makeDirectory(path.dirname(where.value), { recursive: true }).pipe(
    Effect.andThen(fs.writeFileString(where.value, `${text}\n`, { mode: 0o600 })),
    // A file that was there keeps its mode through a write: the token's reference is read by this user alone.
    Effect.andThen(fs.chmod(where.value, 0o600)),
    Effect.mapError((cause) =>
      RepoError.make({ path: where.value, message: `The machine's file could not be written: ${cause.message}` })
    )
  )
  yield* Console.log(
    `Enrolled this machine as ${enrollment.principal} on team ${enrollment.team} (the Worker answered 200): wrote ${where.value}.`
  )
  const after = yield* cache.readKnowing({ args: [], reading })
  yield* Console.log(cacheLine({ plan: after.plan, home: after.inputs.environment.home }))
})

/** One runtime against its pin, in words. */
const pinWords = (pin: RuntimePin): string => {
  const pinned = O.getOrElse(pin.pinned, () => "unreadable")
  const found = O.getOrElse(pin.found, () => "none on PATH")
  return `${pin.runtime}: pinned ${pinned}, found ${found} (${onPin(pin) ? "on the pin" : "off the pin"})`
}

/** The lines `cache status` prints, from what a run reads; never the token. */
const statusLines = (input: { readonly inputs: CacheInputs; readonly plan: CachePlan }): ReadonlyArray<string> => {
  const { inputs } = input
  const { environment } = inputs
  const machine = MachineFile.match(inputs.machine, {
    Absent: ({ file }) =>
      O.match(file, {
        onNone: () => "This machine's file: none, as neither XDG_CONFIG_HOME nor HOME is set (not enrolled).",
        onSome: (where) => `This machine's file: ${where} is not there (not enrolled).`
      }),
    Malformed: ({ file, fault }) => `This machine's file: ${file} is malformed: ${fault}.`,
    Enrolled: ({ file, enrollment }) =>
      `This machine's file: ${file}: principal ${enrollment.principal}, team ${enrollment.team}, ${enrollment.api}, token at ${enrollment.reference}.`
  })
  const choice = settingsOf({ environment, machine: inputs.machine })
  const fromCheckout = SettingsChoice.$is("Found")(choice) && O.isNone(choice.file)
  const checkout = fromCheckout
    ? "This checkout's environment: TURBO_API, TURBO_TEAM and TURBO_TOKEN are all set, and override the machine's file."
    : "This checkout's environment: TURBO_API, TURBO_TEAM and TURBO_TOKEN are not all set, so the machine's file is used."
  const token = TokenReading.match(inputs.reading, {
    Read: () => "Token: read with op read.",
    Unread: ({ why }) => `Token: could not be read (${why}).`,
    NotAsked: () =>
      !SettingsChoice.$is("Found")(choice)
        ? "Token: nothing to read."
        : O.isSome(referenceOf(choice))
          ? "Token: not read, as this run uses no remote cache."
          : "Token: a value in this checkout's environment, passed to turbo as it is."
  })
  return [
    ...(environment.ci ? ["CI is true: the workflow owns the cache, and the runner adds nothing."] : []),
    machine,
    checkout,
    ...A.map(inputs.pins, pinWords),
    token,
    cacheLine({ plan: input.plan, home: environment.home })
  ]
}

/**
 * Prints the machine's file and what it holds, whether this checkout's environment overrides it, the pins against
 * the runtimes found, whether the token can be read, and the line a run here would print. It never fails.
 *
 * @category programs
 */
export const cacheStatus = Effect.fn("Cache.status")(function* (): Effect.fn.Return<void, never, TurboCache> {
  const cache = yield* TurboCache
  const read = yield* cache.read([])
  yield* Effect.forEach(statusLines(read), (line) => Console.log(line), { concurrency: 1, discard: true })
})

/**
 * The remote settings a plan uses, and whether it writes, with why not when it does not; none for a plan with no
 * remote cache.
 */
const remoteOf: (plan: CachePlan) => O.Option<{ readonly call: WorkerCall; readonly publishesNot: O.Option<string> }> =
  CachePlan.match({
    Workflow: () => O.none(),
    ReadWrite: ({ settings }) =>
      O.some({
        call: WorkerCall.make({ api: settings.api, team: settings.team, token: settings.token }),
        publishesNot: O.none()
      }),
    ReadOnly: ({ settings, drift, caller }) =>
      O.some({
        call: WorkerCall.make({ api: settings.api, team: settings.team, token: settings.token }),
        publishesNot: caller.pipe(
          O.getOrElse(() => driftWords(drift)),
          O.some
        )
      }),
    Local: () => O.none()
  })

/** A hash no turbo task has: the SHA-256 of random words. */
const probeHash = Effect.fnUntraced(function* (): Effect.fn.Return<string, never, Repo> {
  const repo = yield* Repo
  const words = yield* Effect.forEach(
    A.makeBy(8, () => Random.nextIntBetween(0, 2_147_483_647)),
    (draw) => draw,
    {
      concurrency: 1
    }
  )
  return yield* repo.sha256(new TextEncoder().encode(`beep cache probe ${A.join(A.map(words, String), " ")}`))
})

/**
 * The probe of a plan that publishes nothing: no write, and a read of an address nothing was stored under. There a 404
 * says the token may read, as a token that may not is refused with 401 or 403.
 */
const probeRead = Effect.fnUntraced(function* (input: {
  readonly call: WorkerCall
  readonly hash: string
  readonly why: string
}): Effect.fn.Return<void, RepoError, CacheWorker> {
  const { call, hash } = input
  const worker = yield* CacheWorker
  yield* Console.log(`Write: skipped, this run publishes nothing (${input.why}).`)
  const got = yield* worker.get({ call, hash })
  const mayRead = got.status === 404 || got.status === 200
  yield* Console.log(
    `Read: GET /v8/artifacts/${hash} answered ${got.status}: ${mayRead ? "the token may read" : "the token may not read"}.`
  )
  if (!mayRead)
    return yield* RepoError.make({ path: call.api, message: `The read failed: GET answered ${got.status}.` })
  yield* Console.log("Probe passed: this machine reads the remote cache, and this run publishes nothing.")
})

/** What the Worker's answer to the probe's upload says: stored, or a token that only reads, or refused. */
const writeWords = (put: WorkerAnswer): string => {
  if (put.status === 200) return "stored"
  const readOnly = put.status === 403 && O.contains(refusalCodeOf(new TextDecoder().decode(put.body)), "read_only")
  return readOnly ? "reads, cannot write" : "refused"
}

/**
 * What the read after the probe's upload says, and whether it passed. After a refused upload nothing is there to read
 * back, and a 404 still says the token may read.
 */
const readBack = (input: {
  readonly stored: boolean
  readonly got: WorkerAnswer
  readonly bytes: Uint8Array
}): { readonly passed: boolean; readonly words: string } => {
  const { got } = input
  if (!input.stored)
    return got.status === 404
      ? { passed: true, words: "the token may read (nothing was stored to read back)" }
      : { passed: false, words: "the token may not read" }
  if (got.status !== 200) return { passed: false, words: "the stored bytes could not be read back" }
  return Bytes.Equivalence(got.body, input.bytes)
    ? { passed: true, words: "the bytes read back match" }
    : { passed: false, words: "the bytes read back differ" }
}

/** The probe of a plan that writes: a few bytes stored under the hash, read back and compared. */
const probeWrite = Effect.fnUntraced(function* (input: {
  readonly call: WorkerCall
  readonly hash: string
}): Effect.fn.Return<void, RepoError, CacheWorker> {
  const { call, hash } = input
  const worker = yield* CacheWorker
  const bytes = new TextEncoder().encode(`beep cache probe ${hash}`)
  const put = yield* worker.put({ call, hash, bytes })
  const stored = put.status === 200
  yield* Console.log(`Write: PUT /v8/artifacts/${hash} answered ${put.status}: ${writeWords(put)}.`)
  const got = yield* worker.get({ call, hash })
  const read = readBack({ stored, got, bytes })
  yield* Console.log(`Read: GET /v8/artifacts/${hash} answered ${got.status}: ${read.words}.`)
  if (!read.passed)
    return yield* RepoError.make({ path: call.api, message: `The read failed: GET answered ${got.status}.` })
  if (!stored)
    return yield* RepoError.make({
      path: call.api,
      message: `The plan writes the remote cache, and the Worker refused the write with ${put.status}.`
    })
  yield* Console.log("Probe passed: this machine reads and writes the remote cache.")
})

/**
 * Proves this machine's read and write with no turbo task: stores a few bytes under a hash of its own with the plan's
 * settings, reads them back and compares, printing each step's status. A token that only reads is told by the
 * Worker's `403 read_only`. A plan that publishes nothing is not made to publish by its probe: the write is skipped.
 * Fails when the read fails, or when the plan writes and the write is refused.
 *
 * @category programs
 */
export const cacheProbe = Effect.fn("Cache.probe")(function* (): Effect.fn.Return<
  void,
  RepoError,
  TurboCache | CacheWorker | Repo
> {
  const cache = yield* TurboCache
  const { inputs, plan } = yield* cache.read([])
  yield* Console.log(cacheLine({ plan, home: inputs.environment.home }))
  const remote = remoteOf(plan)
  if (O.isNone(remote))
    return yield* RepoError.make({
      path: "cache probe",
      message: "Nothing to probe: the plan above uses no remote cache."
    })
  const { call, publishesNot } = remote.value
  const hash = yield* probeHash()
  yield* O.match(publishesNot, {
    onNone: () => probeWrite({ call, hash }),
    onSome: (why) => probeRead({ call, hash, why })
  })
})

/**
 * `cache enroll`: writes this machine's enrollment once, after the Worker accepts its token.
 *
 * @category programs
 */
export const cacheEnrollCommand = Command.make(
  "enroll",
  {
    principal: Flag.String("principal").pipe(
      Flag.withDescription("Who the token was minted for, such as this machine's name (tbk-worker)")
    ),
    token: Flag.String("token").pipe(
      Flag.withDescription("Where the token is in 1Password, op://<vault>/<item>/<field>; never the token itself")
    ),
    api: Flag.String("api").pipe(Flag.withDescription("The cache Worker's address"), Flag.withDefault(defaultCacheApi)),
    team: Flag.String("team").pipe(Flag.withDescription("The team on the Worker"), Flag.withDefault(defaultCacheTeam))
  },
  cacheEnroll
).pipe(
  Command.withShortDescription("Enroll this machine in the shared turbo cache, once; every worktree then uses it"),
  Command.withDescription(
    "Write this machine's enrollment in the shared turbo cache to `$XDG_CONFIG_HOME/beep/inventory-import/turbo-cache.json` (`~/.config/...` when that variable is unset), mode 0600: the Worker's address, the team, the principal and the token's 1Password reference. Every checkout and worktree on the machine then reads and writes the cache with no step of its own; a checkout's own `.env` with all of `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN` still wins. " +
      "It refuses a token that is not an `op://` reference, reads the token with `op read`, and asks the Worker `GET /v8/artifacts/status` with it; anything but 200 is refused with the status, and then nothing is written. The token itself is never written or printed."
  ),
  examples([
    {
      words: '--principal tbk-worker --token "op://tbk-worker-development/Inventory turbo cache tbk-worker/credential"',
      does: "Enrolls this machine on the Worker and team inventory"
    }
  ])
)

/**
 * `cache status`: what a turbo run here would do with the cache, and why.
 *
 * @category programs
 */
export const cacheStatusCommand = Command.make("status", {}, cacheStatus).pipe(
  Command.withShortDescription("Print what a turbo run here would do with the cache, and why, without the token"),
  Command.withDescription(
    "Print, without the token: this machine's file and what it holds (the token's reference may be printed; it is not a secret), whether this checkout's environment overrides it, Node and Bun against `.tool-versions` and `.bun-version`, whether the token can be read, and the line a check run here prints: remote read and write, remote read only (a runtime off its pin publishes nothing), or local only and why. It exits 0 whatever it finds."
  ),
  examples([{ does: "What a check run in this worktree would do with the cache" }])
)

/**
 * `cache probe`: stores a few bytes on the Worker and reads them back.
 *
 * @category programs
 */
export const cacheProbeCommand = Command.make("probe", {}, cacheProbe).pipe(
  Command.withShortDescription("Store a few bytes on the cache Worker and read them back, with no turbo task"),
  Command.withDescription(
    "Prove this machine's read and write with the settings a run here would use: `PUT /v8/artifacts/<hash>` of a few bytes under a hash of its own (64 hexadecimal digits from a random value, which no task's hash can be), then `GET` of the same address, comparing the bytes. Each step's status is printed; a token that only reads is refused the upload with `403 read_only`, said as \"reads, cannot write\". A plan that only reads (off the pins, or a caller's mode that reads) publishes nothing here either: the write is skipped with why, and the read asks for an address nothing was stored under, where 404 means the token may read. It exits non-zero when the read fails, when the plan writes and the write is refused, and when the plan uses no remote cache."
  ),
  examples([{ does: "Stores and reads back a few bytes with this machine's token" }])
)

/**
 * `beep cache <command>`.
 *
 * @category programs
 */
export const cacheCommand = Command.make("cache").pipe(
  Command.withShortDescription("This machine's shared turbo cache: enroll it once, see what a run does, probe it"),
  Command.withDescription(
    "This machine's place in the shared turbo cache. A machine is enrolled once (`cache enroll`), and every checkout and worktree on it then reads and writes the cache through the repository's commands. `cache status` prints what a run here would do and why; `cache probe` stores and reads back a few bytes on the Worker. A token that cannot be read never stops a check: the run uses its local cache and says so."
  ),
  examples([
    { words: "status", does: "What a run here would do with the cache" },
    { words: "probe", does: "Proves this machine's read and write" }
  ]),
  Command.withSubcommands([cacheEnrollCommand, cacheStatusCommand, cacheProbeCommand])
)
