/**
 * A disposable X display for a single browser clipboard handoff.
 *
 * @packageDocumentation
 */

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

const readDisplay = (child: ChildProcessSpawner.ChildProcessHandle) =>
  child.stdout.pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead, Effect.timeout("8 seconds"))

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
 * Runs one capture in a freshly allocated X server and browser profile.
 *
 * @category combinators
 */
export const withPrivateClipboard =
  (source: string) =>
  <A, E, R>(capture: (env: Readonly<Record<string, string>>) => Effect.Effect<A, E, R>) =>
    Effect.scoped(
      Effect.gen(function* () {
        const url = yield* validateSource(source)
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const env = yield* Effect.gen(function* () {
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
          const display = yield* readDisplay(server)
          if (O.isNone(display) || !/^[0-9]+$/u.test(display.value)) return yield* RepoError.make(failure)
          return {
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
        }).pipe(secretFailure(failure))
        const browser = yield* spawner
          .spawn(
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
                "--user-data-dir=" + path.join(env.HOME, "chrome"),
                url.href
              ],
              {
                env,
                extendEnv: false,
                stdin: "ignore",
                stdout: "ignore",
                stderr: "ignore",
                forceKillAfter: "2 seconds"
              }
            )
          )
          .pipe(secretFailure(failure))
        yield* Console.error(
          `Private browser and paste dialog use DISPLAY=${env.DISPLAY} and XAUTHORITY=${env.XAUTHORITY}. Copy only the new value there, then paste once into the masked dialog.`
        )
        return yield* Effect.raceFirst(
          capture(env),
          browser.exitCode.pipe(
            Effect.flatMap(() => Effect.fail(RepoError.make(failure))),
            secretFailure(failure)
          )
        )
      })
    )
