/**
 * The machine gate 9 asks its questions of (`Reason.service.ts`), on Bun's services: it finds the Javas (JAVA_HOME,
 * then `java` on the PATH, then each folder of /usr/lib/jvm, so a machine whose default Java is newer still finds the
 * pinned one), keeps the jar outside the repository, under the user's cache folder by its release, fetches it from
 * the pinned address when it is not there, and runs ROBOT on one document at a time in a temporary folder it removes.
 * What a run must come to, and every refusal, is decided in `Reason.service.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { MachineShape, RobotRequest } from "./Reason.service.ts"
import { JarFound, JarNotFetched, JavaFound, Machine, RobotResult, robotPin } from "./Reason.service.ts"
import { $OntologyId } from "./internal/identity.ts"

const $I = $OntologyId.create("ReasonMachine")

const ProcessResult = S.TaggedUnion({
  Exited: {
    code: S.Int.pipe(S.annotateKey({ description: "The subprocess exit code" })),
    stdout: S.String.pipe(S.annotateKey({ description: "The contents of standard output" })),
    stderr: S.String.pipe(S.annotateKey({ description: "The contents of standard error" }))
  },
  Stopped: {
    reason: S.String.pipe(S.annotateKey({ description: "Why the subprocess could not finish" }))
  }
}).pipe($I.annoteSchema("ProcessResult", { description: "The subprocess output or the reason it stopped" }))

const vendorFolder = "/usr/lib/jvm"

/** A run takes under a second. One that hangs is stopped and counted failed, as a Java that did not start is. */
const runLimit = Duration.minutes(5)
/** A command stopped at the limit is asked to end, then killed: one that ignores the request would hold the gate open. */
const killAfter = Duration.seconds(5)

const machine = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const digest = yield* Digest.Digest
  const client = yield* HttpClient.HttpClient
  const pin = yield* robotPin
  const cache = yield* Config.schema(S.String, "XDG_CACHE_HOME").pipe(
    Config.orElse(() => Config.map(Config.schema(S.String, "HOME"), (home) => path.join(home, ".cache"))),
    Effect.orDie
  )
  const folder = path.join(cache, "inventory-import", "robot", pin.release)
  const jarFile = path.join(folder, pin.file)
  // Where a Java is asked its version: the folder the command runs in, which is there. The jar's folder may not be yet.
  const here = path.resolve(".")

  /** One command run to its end: its exit code and what it printed. A command that could not start, or ran past the
   * limit, is a failed command, never a pass. */
  const run = (command: string, args: ReadonlyArray<string>, cwd: string) =>
    Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(
          ChildProcess.make(command, args, { cwd, stdin: "ignore", forceKillAfter: killAfter })
        )
        const [stdout, stderr, code] = yield* Effect.all(
          [
            handle.stdout.pipe(Stream.decodeText, Stream.mkString),
            handle.stderr.pipe(Stream.decodeText, Stream.mkString),
            handle.exitCode
          ],
          { concurrency: "unbounded" }
        )
        return ProcessResult.cases.Exited.make({ code: Number(code), stdout, stderr })
      })
    ).pipe(
      Effect.timeoutOption(runLimit),
      Effect.map(
        O.match({
          onNone: () => ProcessResult.cases.Stopped.make({ reason: `stopped after ${Duration.format(runLimit)}` }),
          onSome: (ran) => ran
        })
      ),
      Effect.catch((error) => Effect.succeed(ProcessResult.cases.Stopped.make({ reason: String(error) }))),
      // A place that cannot hold a command at all (a file where a folder was expected, as GitHub's runner keeps in
      // /usr/lib/jvm) stops the spawn itself: that too is a command that did not start, not a stop of the gate.
      Effect.catchDefect((stopped) => Effect.succeed(ProcessResult.cases.Stopped.make({ reason: String(stopped) })))
    )

  /** What `java -version` says there, or none when nothing answers. It prints to the error stream. */
  const versionAt = (where: string) =>
    Effect.map(run(where, ["-version"], here), (asked) =>
      JavaFound.make({
        where,
        version:
          ProcessResult.guards.Exited(asked) && asked.code === 0
            ? O.flatMap(Str.match(/version "([^"]+)"/)(asked.stderr), A.get(1))
            : O.none<string>()
      })
    )

  const javas: MachineShape["javas"] = Effect.gen(function* () {
    const home = yield* Config.schema(S.String, "JAVA_HOME").pipe(Config.option, Effect.orDie)
    const installed = yield* Effect.orElseSucceed(fs.readDirectory(vendorFolder), (): ReadonlyArray<string> => [])
    const places = [
      ...A.fromOption(O.map(home, (where) => path.join(where, "bin", "java"))),
      "java",
      ...A.map(A.sort(installed, Str.Order), (where) => path.join(vendorFolder, where, "bin", "java"))
    ]
    return yield* Effect.forEach(A.dedupe(places), versionAt, { concurrency: 1 })
  })

  const jar: MachineShape["jar"] = Effect.flatMap(Effect.option(fs.readFile(jarFile)), (read) =>
    O.match(read, {
      onNone: () => Effect.succeedNone,
      onSome: (bytes) =>
        Effect.map(digest.digestHex(Digest.sha256, bytes), (sha256) =>
          O.some(JarFound.make({ sha256, bytes: ByteSize.bytes(bytes.byteLength) }))
        )
    })
  )

  const fetch: MachineShape["fetch"] = Effect.fn("reason.fetch")(function* (
    url: string
  ): Effect.fn.Return<void, JarNotFetched> {
    const refused = (cause: unknown) => JarNotFetched.make({ url, reason: Formatter.format(cause) })
    const bytes = yield* HttpClient.withScope(client)
      .get(url)
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((response) => response.arrayBuffer),
        Effect.scoped,
        Effect.mapError(refused)
      )
    // Written beside its place and moved there whole, so a fetch that stops halfway leaves no jar.
    yield* Effect.mapError(
      Effect.andThen(
        fs.makeDirectory(folder, { recursive: true }),
        Effect.andThen(fs.writeFile(`${jarFile}.part`, new Uint8Array(bytes)), fs.rename(`${jarFile}.part`, jarFile))
      ),
      refused
    )
  })

  const robot: MachineShape["robot"] = Effect.fn("reason.robot")(function* (
    input: RobotRequest
  ): Effect.fn.Return<RobotResult> {
    // The temporary folder is removed when the run's scope closes.
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const work = yield* Effect.orDie(fs.makeTempDirectoryScoped({ prefix: "reason-" }))
        const document = path.join(work, "run.ttl")
        const report = path.join(work, "profile.txt")
        yield* Effect.orDie(fs.writeFileString(document, input.document))
        const flags =
          input.command === "validate-profile" ? ["--profile", "DL", "--output", report] : ["--reasoner", "hermit"]
        const ran = yield* run(input.java, ["-jar", jarFile, input.command, "--input", document, ...flags], work)
        const written = yield* Effect.orElseSucceed(fs.readFileString(report), () => "")
        return ProcessResult.match(ran, {
          Exited: ({ code, stdout, stderr }) =>
            RobotResult.make({ code, output: A.join(A.filter([stdout, stderr, written], Str.isNonEmpty), "\n") }),
          Stopped: ({ reason }) =>
            RobotResult.make({ code: 1, output: A.join(A.filter([written, reason], Str.isNonEmpty), "\n") })
        })
      })
    )
  })

  return Machine.of({ javas, jar, fetch, robot })
})

/**
 * The machine on supplied filesystem, subprocess, HTTP and digest services.
 *
 * @category layers
 */
export const machineLayer = Layer.effect(Machine, Effect.orDie(machine))

/**
 * The reasoner's HTTP client and digest with platform services supplied by the entry point.
 *
 * @category layers
 */
export const machineLive = machineLayer.pipe(
  Layer.provide(Layer.mergeAll(FetchHttpClient.layer, Digest.layerWebCrypto))
)
