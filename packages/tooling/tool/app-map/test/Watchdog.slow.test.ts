/**
 * Kill only the capture owner and observe its registered Linux browser independently of Playwright.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"
import * as Process from "node:process"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { makeRawFolder } from "../src/RawFolder.task.ts"
import { Target } from "../src/Target.schema.ts"
import { $I } from "../src/internal/identity.ts"

class RegisteredProcess extends S.Opaque<RegisteredProcess, { readonly brand: unique symbol }>()(
  S.Struct({ pid: S.Int, startTicks: S.String }).pipe(
    $I.annotate("RegisteredProcess", { description: "A process the session lock receipt registers" })
  )
) {}
declare namespace RegisteredProcess {
  export interface Encoded {
    readonly pid: number
    readonly startTicks: string
  }
}
const RegisteredOwnerFromJson = S.fromJsonString(
  S.Struct({ owner: RegisteredProcess, browser: RegisteredProcess })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))

layer(NodeServices.layer, { excludeTestServices: true })("capture owner", (it) => {
  it.effect.runIf(Process.platform === "linux")(
    "refuses a second owner, loses its browser on SIGKILL, then admits a fresh session",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | PlatformError.PlatformError | S.SchemaError | Cause.NoSuchElementError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const fixture = yield* Effect.acquireRelease(
        makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
        (dir) => fs.remove(dir, { recursive: true }).pipe(Effect.orDie)
      )
      const policy = Target.make({
        id: "owner-fixture",
        hosts: ["localhost"],
        apiHost: "localhost",
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw: paths.join(fixture, "raw"), lock: paths.join(fixture, "lock"), map: paths.join(fixture, "map") }
      })
      const targetFile = paths.join(fixture, "target.json")
      const encoded = yield* Target.FromJson.encodeEffect(policy)
      yield* fs.writeFileString(targetFile, encoded)
      const start = (hold: boolean) =>
        spawner.spawn(
          ChildProcess.make(
            "bun",
            [
              paths.resolve(import.meta.dirname, "../src/bin.main.ts"),
              "capture",
              "check-owner",
              "--target",
              targetFile
            ],
            { stdin: hold ? Stream.never : Stream.empty, stdout: "pipe", stderr: "pipe", extendEnv: true }
          )
        )
      const receiptFile = paths.join(policy.folders.lock, "owner.json")
      const owner = yield* start(true)
      const ready = yield* owner.stdout.pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead)
      const line = yield* Effect.fromOption(ready)
      expect(line).toContain("Offline browser ready")
      const saved = yield* fs.readFileString(receiptFile)
      const receipt = yield* RegisteredOwnerFromJson.decodeEffect(saved)
      expect(receipt.owner.pid).toBe(owner.pid)
      const statPath = "/proc/" + receipt.browser.pid + "/stat"
      const command = yield* fs.readFileString("/proc/" + receipt.browser.pid + "/cmdline")
      expect(command).toContain(policy.folders.raw)
      // A missing kernel record, or ESRCH if the process exits between open and read, means the browser has exited.
      const alive = fs.readFileString(statPath).pipe(
        Effect.flatMap((stat): Effect.Effect<boolean, string> => {
          const close = Str.lastIndexOf(stat, ")")
          if (O.isNone(close)) return Effect.fail("Malformed kernel process record")
          const fields = pipe(stat, Str.slice(close.value + 2), Str.split(" "))
          return Effect.succeed(fields[19] === receipt.browser.startTicks && fields[0] !== "Z" && fields[0] !== "X")
        }),
        Effect.catchReasons("PlatformError", {
          NotFound: () => Effect.succeed(false),
          Unknown: (reason, error) =>
            P.hasProperty(reason.cause, "code") && (reason.cause.code === "ESRCH" || reason.cause.code === "ENOENT")
              ? Effect.succeed(false)
              : Effect.fail(error)
        })
      )
      const before = yield* alive
      expect(before).toBe(true)
      const contender = yield* start(false)
      const denied = yield* contender.stderr.pipe(Stream.decodeText(), Stream.mkString)
      const refused = yield* contender.exitCode
      expect(refused).not.toBe(0)
      expect(denied).toContain("target lock")
      // A group kill could also kill Chrome and produce a false positive.
      yield* Effect.sync(() => Process.kill(owner.pid, "SIGKILL"))
      yield* owner.exitStatus
      // A real browser process exits on its own time, so poll it on the live clock.
      yield* alive.pipe(
        Effect.repeat({ schedule: Schedule.spaced("50 millis"), while: (stillAlive) => stillAlive }),
        Effect.timeoutOrElse({
          duration: "10 seconds",
          orElse: () => Effect.fail("Chrome survived loss of its owner.")
        })
      )
      const replacement = yield* start(false)
      const status = yield* replacement.exitCode
      expect(status).toBe(0)
      const retained = yield* fs.exists(receiptFile)
      expect(retained).toBe(false)
    }, Effect.scoped),
    { timeout: 30_000 }
  )
})
