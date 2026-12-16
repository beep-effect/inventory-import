/**
 * A private X display for a single browser clipboard handoff.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { secretFailure } from "./SecretCapture.rules.ts"

const failure = {
  path: "secrets paste",
  message: "Could not start a private browser clipboard. Check that Xvfb and Google Chrome are installed."
}

const installService = {
  path: "secrets paste",
  message: "Install and reload the two agent Chrome services from the agent sign-in skill before reusing the profile."
}

const agentUnavailable = {
  path: "secrets paste",
  message: "The dedicated agent Chrome profile is busy or its private capture service could not start."
}

const cleanupFailure = {
  path: "secrets paste",
  message: "Could not confirm that the capture browser and private display closed. The vault write was skipped."
}

const invalidSource = () =>
  RepoError.make({
    path: "secrets paste",
    message: "Supply an HTTPS source page or a localhost HTTP fixture. Open it in the private browser before copying."
  })

const validateSource = (source: string) =>
  Effect.try({ try: () => new URL(source), catch: invalidSource }).pipe(
    Effect.filterOrFail(
      (url) =>
        Str.isEmpty(url.username) &&
        Str.isEmpty(url.password) &&
        (url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost")),
      invalidSource
    )
  )

const managerCommand = (args: ReadonlyArray<string>) =>
  ChildProcess.make("/usr/bin/systemctl", ["--user", ...args], {
    stdin: "ignore",
    stderr: "ignore",
    forceKillAfter: "2 seconds"
  })

const agentRuntime = Effect.gen(function* () {
  const home = yield* Config.String("HOME")
  const runtime = yield* Config.String("XDG_RUNTIME_DIR")
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const root = path.join(home, ".local", "share", "inventory-import-agent-chrome")
  const installed = yield* spawner.string(
    managerCommand(["show", "--property=ExecStart", "--value", "inventory-import-agent-chrome.service"])
  )
  // Older sign-in units did not take the shared lease.
  const lease = `path=/usr/bin/flock ; argv[]=/usr/bin/flock --nonblock --no-fork ${root} `
  if (!path.isAbsolute(runtime) || !Str.includes(lease)(installed)) return yield* RepoError.make(installService)
  const captureUnit = yield* spawner.string(
    managerCommand([
      "show",
      "--property=LoadState",
      "--value",
      "inventory-import-agent-capture@installation-check.service"
    ])
  )
  if (Str.trim(captureUnit) !== "loaded") return yield* RepoError.make(installService)
  return runtime
}).pipe(Effect.timeout("8 seconds"), secretFailure(installService))

// Xauthority uses length-prefixed fields in network byte order. FamilyWild lets Xvfb select the display number.
const xAuthority = () => {
  const protocol = new TextEncoder().encode("MIT-MAGIC-COOKIE-1")
  const cookie = crypto.getRandomValues(new Uint8Array(16))
  return new Uint8Array([255, 255, 0, 0, 0, 0, 0, protocol.length, ...protocol, 0, cookie.length, ...cookie])
}

type DisplayEnvironment = R.ReadonlyRecord<string, string> & { readonly HOME: string; readonly DISPLAY: string }

const privateDisplay = Effect.fn("privateDisplay")(
  function* (
    directory: string
  ): Effect.fn.Return<
    { readonly env: DisplayEnvironment; readonly server: ChildProcessSpawner.ChildProcessHandle },
    PlatformError.PlatformError | RepoError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const authority = path.join(directory, "Xauthority")
    yield* fs.writeFile(authority, xAuthority(), { mode: 0o600 })
    const server = yield* spawner.spawn(
      ChildProcess.make("Xvfb", ["-displayfd", "1", "-nolisten", "tcp", "-auth", authority], {
        env: { HOME: directory, PATH: "/usr/bin:/bin" },
        extendEnv: false,
        stdin: "ignore",
        stdout: "pipe",
        stderr: "ignore",
        forceKillAfter: "2 seconds"
      })
    )
    const display = yield* server.stdout.pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead)
    if (O.isNone(display) || !/^[0-9]+$/u.test(display.value)) return yield* RepoError.make(failure)
    const env = {
      DISPLAY: `:${display.value}`,
      XAUTHORITY: authority,
      HOME: directory,
      XDG_RUNTIME_DIR: directory,
      XDG_CONFIG_HOME: path.join(directory, "config"),
      XDG_CACHE_HOME: path.join(directory, "cache"),
      XDG_DATA_HOME: path.join(directory, "data"),
      XDG_STATE_HOME: path.join(directory, "state"),
      DBUS_SESSION_BUS_ADDRESS: "disabled:",
      QT_QPA_PLATFORM: "xcb",
      PATH: "/usr/bin:/bin"
    }
    return { env, server }
  },
  Effect.timeout("8 seconds"),
  secretFailure(failure)
)

const disposableBrowser = Effect.fn("disposableBrowser")(function* (request: {
  readonly source: URL
  readonly env: DisplayEnvironment
}): Effect.fn.Return<
  ChildProcessSpawner.ChildProcessHandle,
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | Path.Path | Scope.Scope
> {
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  return yield* spawner.spawn(
    ChildProcess.make(
      "google-chrome-stable",
      [
        "--ozone-platform=x11",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-sync",
        "--disable-extensions",
        "--password-store=basic",
        "--user-data-dir=" + path.join(request.env.HOME, "chrome"),
        request.source.href
      ],
      {
        env: request.env,
        extendEnv: false,
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
        forceKillAfter: "2 seconds"
      }
    )
  )
}, secretFailure(failure))

const withAgentBrowser = ({
  source,
  display,
  directory
}: {
  readonly source: URL
  readonly display: string
  readonly directory: string
}) =>
  Effect.fnUntraced(function* <A, E, R>(
    paste: Effect.Effect<A, E, R>
  ): Effect.fn.Return<
    A,
    E | RepoError,
    R | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const instance = `inventory-import-agent-capture@${path.basename(directory)}.service`
    yield* fs
      .writeFileString(path.join(directory, "source"), `${source.href}\n`, { mode: 0o600 })
      .pipe(secretFailure(agentUnavailable))
    yield* fs
      .writeFileString(path.join(directory, "display"), `${display}\n`, { mode: 0o600 })
      .pipe(secretFailure(agentUnavailable))
    yield* fs
      .writeFileString(path.join(directory, "close-request"), '{"id":1,"method":"Browser.close"}\0', { mode: 0o600 })
      .pipe(secretFailure(agentUnavailable))
    yield* spawner
      .exitCode(
        ChildProcess.make("/usr/bin/mkfifo", ["--mode=0600", path.join(directory, "close")], {
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore"
        })
      )
      .pipe(
        Effect.filterOrFail(
          (code) => code === 0,
          () => RepoError.make(agentUnavailable)
        ),
        secretFailure(agentUnavailable)
      )
    const control = (action: string) =>
      spawner.exitCode(managerCommand([action, instance])).pipe(Effect.timeout("20 seconds"))
    const start = control("start").pipe(
      Effect.filterOrFail(
        (code) => code === 0,
        () => RepoError.make(agentUnavailable)
      ),
      secretFailure(agentUnavailable)
    )
    const active = control("is-active").pipe(
      Effect.filterOrFail(
        (code) => code === 0,
        () => RepoError.make(agentUnavailable)
      ),
      secretFailure(agentUnavailable)
    )
    const stop = control("stop").pipe(
      Effect.filterOrFail(
        (code) => code === 0,
        () => RepoError.make(cleanupFailure)
      ),
      secretFailure(cleanupFailure)
    )
    const closed = fs.exists(path.join(directory, "closed")).pipe(
      Effect.filterOrFail(
        (confirmed) => confirmed,
        () => RepoError.make(cleanupFailure)
      ),
      Effect.asVoid,
      secretFailure(cleanupFailure)
    )
    return yield* Effect.acquireUseRelease(
      start,
      () =>
        Effect.raceFirst(
          paste.pipe(Effect.tap(() => active)),
          active.pipe(Effect.repeat(Schedule.spaced("250 millis")), Effect.andThen(Effect.never))
        ),
      (_, result) => stop.pipe(Effect.andThen(Exit.isSuccess(result) ? closed : Effect.void))
    )
  })

const stopped = (child: ChildProcessSpawner.ChildProcessHandle) =>
  child.exitCode.pipe(Effect.andThen(Effect.fail(RepoError.make(failure))), secretFailure(failure))

/**
 * Runs one capture on a freshly allocated X server, optionally using the service-owned dedicated profile.
 *
 * @category combinators
 */
export const withPrivateClipboard =
  ({ source, reuseAgentProfile }: { readonly source: string; readonly reuseAgentProfile: boolean }) =>
  <A, E, R>(capture: (env: R.ReadonlyRecord<string, string>) => Effect.Effect<A, E, R>) =>
    Effect.scoped(
      Effect.gen(function* () {
        const url = yield* validateSource(source)
        const fs = yield* FileSystem.FileSystem
        const runtime = yield* reuseAgentProfile ? agentRuntime : Effect.undefined
        const directory = yield* fs
          .makeTempDirectoryScoped({ directory: runtime, prefix: "beep-private-clipboard-" })
          .pipe(secretFailure(failure))
        const { env, server } = yield* privateDisplay(directory)
        const paste = Console.error(
          `Private browser and paste dialog use DISPLAY=${env.DISPLAY} and XAUTHORITY=${env.XAUTHORITY}. Copy only the new value there, then paste once into the masked dialog.`
        ).pipe(Effect.andThen(capture(env)))
        if (runtime === undefined) {
          const browser = yield* disposableBrowser({ source: url, env })
          return yield* Effect.raceFirst(paste, Effect.raceFirst(stopped(browser), stopped(server)))
        }
        return yield* paste.pipe(
          Effect.raceFirst(stopped(server)),
          withAgentBrowser({ source: url, display: env.DISPLAY, directory }),
          Effect.tap(() => server.kill({ forceKillAfter: "2 seconds" }).pipe(secretFailure(cleanupFailure)))
        )
      })
    )
