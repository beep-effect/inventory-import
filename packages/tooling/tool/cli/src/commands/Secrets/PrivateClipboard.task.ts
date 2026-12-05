/**
 * A private X display for a single browser clipboard handoff.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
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

const busy = {
  path: "secrets paste",
  message: "The dedicated agent Chrome profile is busy or its exclusive lease could not be acquired."
}
const installService = {
  path: "secrets paste",
  message: "Install and reload the agent Chrome service from the agent sign-in skill before reusing its profile."
}

const incompatibleStore = {
  path: "secrets paste",
  message: "Profile reuse requires a dedicated agent Chrome profile already provisioned with the basic password store."
}

const readFirstLine = (child: ChildProcessSpawner.ChildProcessHandle) =>
  child.stdout.pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead, Effect.timeout("8 seconds"))

const agentProfileRoot = Effect.gen(function* () {
  const home = yield* Config.String("HOME")
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const root = path.join(home, ".local", "share", "inventory-import-agent-chrome")
  const unit = yield* spawner
    .string(
      ChildProcess.make(
        "systemctl",
        ["--user", "show", "--property=ExecStart", "--value", "inventory-import-agent-chrome.service"],
        { stdin: "ignore", stderr: "ignore", forceKillAfter: "2 seconds" }
      )
    )
    .pipe(Effect.timeout("8 seconds"), secretFailure(installService))
  const leasePrefix = `path=/usr/bin/flock ; argv[]=/usr/bin/flock --nonblock --no-fork ${root} `
  if (!path.isAbsolute(home) || !Str.includes(leasePrefix)(unit)) return yield* RepoError.make(installService)
  // The capture has no desktop keyring. Keep profiles using the service's automatic backend unopened.
  if (!Str.includes(" --password-store=basic ")(unit)) return yield* RepoError.make(incompatibleStore)
  return root
}).pipe(Effect.catchTag("ConfigError", () => Effect.fail(RepoError.make(installService))))

const acquireAgentProfile = Effect.gen(function* () {
  const root = yield* agentProfileRoot
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  // flock retains the directory lock while tee echoes the marker and waits on the open pipe.
  const lease = yield* spawner
    .spawn(
      ChildProcess.make("/usr/bin/flock", ["--nonblock", "--no-fork", root, "/usr/bin/tee", "/dev/null"], {
        extendEnv: false,
        stdin: Stream.make(new TextEncoder().encode("ready\n")).pipe(Stream.concat(Stream.never)),
        stdout: "pipe",
        stderr: "ignore",
        forceKillAfter: "2 seconds"
      })
    )
    .pipe(secretFailure(busy))
  const ready = yield* readFirstLine(lease).pipe(secretFailure(busy))
  if (O.isNone(ready) || ready.value !== "ready") return yield* RepoError.make(busy)

  const profile = path.join(root, "chrome")
  const assertIdle = fs.lstat(path.join(profile, "SingletonLock")).pipe(
    Effect.flatMap(() => Effect.fail(RepoError.make(busy))),
    Effect.catchReason("PlatformError", "NotFound", () => Effect.void),
    secretFailure(busy)
  )
  // Refuse existing Chrome ownership, including a stale or unfamiliar lock.
  yield* assertIdle
  return { root, profile, lease, assertIdle }
})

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

// Xauthority uses length-prefixed fields in network byte order. FamilyWild lets Xvfb select the display number.
const xAuthority = () => {
  const protocol = new TextEncoder().encode("MIT-MAGIC-COOKIE-1")
  const cookie = crypto.getRandomValues(new Uint8Array(16))
  return new Uint8Array([255, 255, 0, 0, 0, 0, 0, protocol.length, ...protocol, 0, cookie.length, ...cookie])
}

/**
 * Runs one capture on a freshly allocated X server, optionally retaining the agent browser profile.
 *
 * @category combinators
 */
export const withPrivateClipboard =
  ({ source, reuseAgentProfile }: { readonly source: string; readonly reuseAgentProfile: boolean }) =>
  <A, E, R>(capture: (env: Readonly<Record<string, string>>) => Effect.Effect<A, E, R>) =>
    Effect.scoped(
      Effect.gen(function* () {
        const url = yield* validateSource(source)
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const agent = yield* reuseAgentProfile ? acquireAgentProfile : Effect.succeed(undefined)
        const run = Effect.scoped(
          Effect.gen(function* () {
            const directory = yield* fs.makeTempDirectoryScoped({ prefix: "beep-private-clipboard-" })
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
            const display = yield* readFirstLine(server)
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
            const home = agent?.root ?? directory
            const browser = yield* spawner
              .spawn(
                ChildProcess.make(
                  agent === undefined ? "google-chrome-stable" : "/opt/google/chrome/google-chrome",
                  [
                    "--ozone-platform=x11",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--disable-background-networking",
                    "--disable-sync",
                    "--disable-extensions",
                    "--password-store=basic",
                    "--user-data-dir=" + (agent?.profile ?? path.join(home, "chrome")),
                    ...(agent === undefined ? [] : ["--remote-debugging-pipe", "--profile-directory=Default"]),
                    url.href
                  ],
                  {
                    env:
                      agent === undefined
                        ? env
                        : {
                            ...env,
                            HOME: home,
                            XDG_CONFIG_HOME: path.join(home, "config"),
                            XDG_CACHE_HOME: path.join(home, "cache"),
                            XDG_DATA_HOME: path.join(home, "data"),
                            XDG_STATE_HOME: path.join(home, "state")
                          },
                    extendEnv: false,
                    stdin: "ignore",
                    stdout: "ignore",
                    stderr: "ignore",
                    additionalFds:
                      agent === undefined ? undefined : { fd3: { type: "input" }, fd4: { type: "output" } },
                    forceKillAfter: "2 seconds"
                  }
                )
              )
              .pipe(secretFailure(failure))
            const paste = Console.error(
              `Private browser and paste dialog use DISPLAY=${env.DISPLAY} and XAUTHORITY=${env.XAUTHORITY}. Copy only the new value there, then paste once into the masked dialog.`
            ).pipe(
              Effect.andThen(
                Effect.raceFirst(
                  capture(env),
                  Effect.raceFirst(browser.exitCode, server.exitCode).pipe(
                    Effect.andThen(Effect.fail(RepoError.make(failure))),
                    secretFailure(failure)
                  )
                )
              )
            )
            if (agent === undefined) return yield* paste

            const cleanup = {
              path: "secrets paste",
              message:
                "Could not confirm that the capture browser and private display closed. The vault write was skipped."
            }
            return yield* paste.pipe(
              Effect.onExit(() =>
                Effect.gen(function* () {
                  // Close normally so Chrome flushes the profile before the private X server is stopped.
                  yield* Stream.make('{"id":1,"method":"Browser.close"}\0').pipe(
                    Stream.encodeText,
                    Stream.run(browser.getInputFd(3))
                  )
                  const exit = yield* browser.exitCode
                  if (exit !== 0) return yield* RepoError.make(cleanup)
                  yield* server.kill({ forceKillAfter: "2 seconds" })
                  yield* agent.assertIdle
                }).pipe(Effect.timeout("8 seconds"), secretFailure(cleanup))
              )
            )
          }).pipe(
            Effect.catchTags({
              PlatformError: () => Effect.fail(RepoError.make(failure)),
              TimeoutError: () => Effect.fail(RepoError.make(failure))
            })
          )
        )
        return yield* agent === undefined
          ? run
          : Effect.raceFirst(
              run,
              agent.lease.exitCode.pipe(Effect.andThen(Effect.fail(RepoError.make(busy))), secretFailure(busy))
            )
      })
    )
