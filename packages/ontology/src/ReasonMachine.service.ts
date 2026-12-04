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
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { Invariant } from "@inventory/kernel/Invariant"

import type { MachineShape, RobotRequest } from "./Reason.service.ts"
import {
  CacheFolderUnset,
  JarFound,
  JarNotFetched,
  JavaFound,
  JavaVersionFromProbe,
  Machine,
  MachineNotRead,
  RobotCommand,
  RobotResult,
  WorkFileNotWritten,
  robotPin
} from "./Reason.service.ts"
import { $OntologyId } from "./internal/identity.ts"
import { ProcessResult } from "./internal/processResult.ts"

const $I = $OntologyId.create("ReasonMachine")

const vendorFolder = "/usr/lib/jvm"

/**
 * The defect a spawn dies with when its place cannot hold a command at all: a file where a folder was expected, as
 * GitHub's runner keeps in /usr/lib/jvm, refused by the system call itself (`ENOTDIR`). It is a command that did not
 * start, as a platform error of the spawn is; any other defect is not.
 */
class LaunchRefused extends S.Opaque<LaunchRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the syscall reported by Node's subprocess error
    syscall: S.Literal("spawn").pipe(S.annotateKey({ description: "The system call that refused" })),
    code: S.String.pipe(S.annotateKey({ description: "The system's error code, as ENOTDIR" }))
  }).pipe($I.annoteSchema("LaunchRefused", { description: "A spawn the system refused to start" }))
) {}
const isLaunchRefused = S.is(LaunchRefused)

/** A run takes under a second. One that hangs is stopped and counted failed, as a Java that did not start is. */
const runLimit = Duration.minutes(5)
/** The jar is 83 MB: a download that has not ended in five minutes is stopped and refused, never waited on. */
const downloadLimit = Duration.minutes(5)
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
    Effect.mapError((cause) => CacheFolderUnset.make({ cause }))
  )
  // Where a Java is asked its version: the folder the command runs in, which is there. The jar's folder may not be yet.
  const here = path.resolve(".")
  // A relative setting is read from the folder the command runs in, as a person typing it means it, so the jar ROBOT
  // is given from its temporary folder is the one read here (decision of 2026-12-01, "relative paths resolved").
  const folder = path.resolve(here, cache, "inventory-import", "robot", pin.release)
  const jarFile = path.join(folder, pin.file)

  /** One command run to its end: its exit code and what it printed. A command that could not start, or ran past the
   * limit, is a failed command, never a pass. */
  const run: {
    (args: ReadonlyArray<string>, cwd: string): (command: string) => Effect.Effect<ProcessResult>
    (command: string, args: ReadonlyArray<string>, cwd: string): Effect.Effect<ProcessResult>
  } = dual(3, (command: string, args: ReadonlyArray<string>, cwd: string): Effect.Effect<ProcessResult> =>
    Effect.scoped(
      Effect.gen(function* () {
        // Only the spawn is recovered: its platform error, or the one defect a place that cannot hold a command dies
        // with. A defect of reading the output, or of releasing the process, reaches the CLI's ending whole.
        const spawned: Result.Result<
          ChildProcessSpawner.ChildProcessHandle,
          PlatformError.PlatformError | LaunchRefused
        > = yield* spawner
          .spawn(ChildProcess.make(command, args, { cwd, stdin: "ignore", forceKillAfter: killAfter }))
          .pipe(
            Effect.result,
            Effect.catchDefect((defect) =>
              isLaunchRefused(defect) ? Effect.succeed(Result.fail(defect)) : Effect.die(defect)
            )
          )
        return yield* Result.match(spawned, {
          onFailure: (refused) =>
            Effect.succeed(
              ProcessResult.cases.Stopped.make({ reason: diagnosticPath({ text: String(refused), file: command }) })
            ),
          onSuccess: (handle) =>
            Effect.all(
              [
                handle.stdout.pipe(Stream.decodeText, Stream.mkString),
                handle.stderr.pipe(Stream.decodeText, Stream.mkString),
                handle.exitCode
              ],
              { concurrency: "unbounded" }
            ).pipe(
              Effect.map(([stdout, stderr, code]) =>
                ProcessResult.cases.Exited.make({ code: Number(code), stdout, stderr })
              ),
              // A run whose output or exit the platform could not read did not reach an end the gate can read.
              Effect.catch((error) =>
                Effect.succeed(
                  ProcessResult.cases.Stopped.make({ reason: `its output could not be read: ${String(error)}` })
                )
              )
            )
        })
      })
    ).pipe(
      Effect.timeoutOption(runLimit),
      Effect.map(
        O.match({
          onNone: () => ProcessResult.cases.Stopped.make({ reason: `stopped after ${Duration.format(runLimit)}` }),
          onSome: (ran) => ran
        })
      )
    )
  )

  /** What `java -version` says there, or none when nothing answers. It prints to the error stream. */
  const versionAt = (where: string) =>
    Effect.flatMap(run(where, ["-version"], here), (asked) =>
      ProcessResult.match(asked, {
        Exited: ({ code, stderr }) =>
          code === 0 ? S.decodeEffect(JavaVersionFromProbe)(stderr) : Effect.succeed(O.none<string>()),
        Stopped: () => Effect.succeed(O.none<string>())
      }).pipe(
        Effect.flatMap((version) => S.decodeEffect(JavaFound)({ where, version })),
        Effect.catchTag("SchemaError", () =>
          Effect.die(
            Invariant.make({ message: "a Java's version, or the place it was found, did not read as a probe" })
          )
        )
      )
    )

  const javas: MachineShape["javas"] = Effect.gen(function* () {
    const home = yield* Config.schema(S.String, "JAVA_HOME").pipe(
      Config.option,
      Effect.catchTag("ConfigError", () =>
        Effect.die(Invariant.make({ message: "the process's environment could not be read for JAVA_HOME" }))
      )
    )
    // A machine with no such folder has no Java installed there; one whose folder cannot be listed is refused.
    const installed = yield* fs.readDirectory(vendorFolder).pipe(
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed<ReadonlyArray<string>>([])),
      Effect.mapError((cause) => MachineNotRead.make({ step: "ListJavaInstallations", cause }))
    )
    const places = [
      // Resolved where the command runs: ROBOT runs this Java from its temporary folder.
      ...A.fromOption(O.map(home, (where) => path.resolve(here, where, "bin", "java"))),
      "java",
      ...A.map(A.sort(installed, Str.Order), (where) => path.join(vendorFolder, where, "bin", "java"))
    ]
    return yield* Effect.forEach(A.dedupe(places), versionAt, { concurrency: 1 })
  })

  // Only a jar that is not there is a miss, and is fetched; one that is there and cannot be read is refused.
  const kept = fs.readFile(jarFile).pipe(
    Effect.asSome,
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
    Effect.mapError((cause) => MachineNotRead.make({ step: "ReadJar", cause }))
  )
  const jar: MachineShape["jar"] = Effect.flatMap(kept, (read) =>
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
    // The request and its whole body within the deadline: a server that answers and then holds the body open stops
    // here, before anything is staged, rather than holding gate 9 open.
    const bytes = yield* HttpClient.withScope(client)
      .get(url)
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap((response) => response.arrayBuffer),
        Effect.scoped,
        Effect.mapError(refused),
        Effect.timeoutOrElse({
          duration: downloadLimit,
          orElse: () =>
            Effect.fail(
              JarNotFetched.make({ url, reason: `no whole jar arrived within ${Duration.format(downloadLimit)}` })
            )
        })
      )
    // Written in a folder of this fetch's own beside its place, and moved there whole: a fetch that stops halfway
    // leaves no jar, two at once never share a file, and the scope removes the folder however the fetch ends.
    yield* Effect.mapError(
      Effect.scoped(
        Effect.gen(function* () {
          yield* fs.makeDirectory(folder, { recursive: true })
          const staging = yield* fs.makeTempDirectoryScoped({ directory: folder, prefix: ".fetch-" })
          const staged = path.join(staging, pin.file)
          yield* fs.writeFile(staged, new Uint8Array(bytes))
          yield* fs.rename(staged, jarFile)
        })
      ),
      refused
    )
  })

  const robot: MachineShape["robot"] = Effect.fn("reason.robot")(function* (
    input: RobotRequest
  ): Effect.fn.Return<RobotResult, WorkFileNotWritten | MachineNotRead> {
    // The temporary folder is removed when the run's scope closes.
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const work = yield* fs
          .makeTempDirectoryScoped({ prefix: "reason-" })
          .pipe(Effect.mapError((cause) => WorkFileNotWritten.make({ step: "MakeWorkFolder", cause })))
        const document = path.join(work, "run.ttl")
        const report = path.join(work, "profile.txt")
        yield* fs
          .writeFileString(document, input.document)
          .pipe(Effect.mapError((cause) => WorkFileNotWritten.make({ step: "WriteDocument", cause })))
        const flags = RobotCommand.match(input.command, {
          "validate-profile": () => ["--profile", "DL", "--output", report],
          reason: () => ["--reasoner", "hermit"]
        })
        const ran = yield* run(input.java, ["-jar", jarFile, input.command, "--input", document, ...flags], work)
        // Only the profile check is given the report's path. A report it did not write is none; one it wrote that
        // cannot be read is refused, so a profile refusal never loses what ROBOT said.
        const written = yield* RobotCommand.match(input.command, {
          "validate-profile": () =>
            fs.readFileString(report).pipe(
              Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed("")),
              Effect.mapError((cause) => MachineNotRead.make({ step: "ReadProfileReport", cause }))
            ),
          reason: () => Effect.succeed("")
        })
        return ProcessResult.match(ran, {
          Exited: ({ code, stdout, stderr }) =>
            RobotResult.cases.Exited.make({
              code,
              output: A.join(A.filter([stdout, stderr, written], Str.isNonEmpty), "\n")
            }),
          Stopped: ({ reason }) =>
            RobotResult.cases.Stopped.make({ output: A.join(A.filter([written, reason], Str.isNonEmpty), "\n") })
        })
      })
    )
  })

  return Machine.of({ javas, jar, fetch, robot })
})

/**
 * The machine on supplied filesystem, subprocess, HTTP and digest services. It fails to build when the pin does not
 * read or no cache folder is set, each a refusal of gate 9 (`refusalSentence`).
 *
 * @category layers
 */
export const machineLayer = Layer.effect(Machine, machine)

/**
 * The reasoner's HTTP client and digest with platform services supplied by the entry point.
 *
 * @category layers
 */
export const machineLive = machineLayer.pipe(
  Layer.provide(Layer.mergeAll(FetchHttpClient.layer, Digest.layerWebCrypto))
)
