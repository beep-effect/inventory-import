/**
 * Find the process that serves a local X display, by its lock file, without connecting to the display or opening a
 * window.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { XDisplay } from "./HiddenDisplay.schema.ts"
import { DisplayOwner } from "./HiddenDisplay.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The reader of what serves an X display.
 *
 * @category services
 */
export interface DisplayServerShape {
  /** The process that holds the display's lock file and socket, or why none could be proven. */
  readonly owner: (display: XDisplay) => Effect.Effect<DisplayOwner>
}

/**
 * Where the X lock files, the X sockets and the process table are read from
 *
 * @category models
 */
export interface DisplayServerPaths {
  readonly locks: string
  readonly sockets: string
  readonly processes: string
}

const systemPaths: DisplayServerPaths = { locks: "/tmp", sockets: "/tmp/.X11-unix", processes: "/proc" }

const absent = (reason: string) => DisplayOwner.cases.Absent.make({ reason })

/**
 * Reads what serves an X display.
 *
 * @category services
 */
export class DisplayServer extends Context.Service<DisplayServer, DisplayServerShape>()($I.id("DisplayServer")) {
  /**
   * Read the display's lock file (`.X<n>-lock`, the server's process id), require its socket (`X<n>`), and read that
   * process's executable and command line from the process table. Anything that cannot be read is `Absent`, with the
   * file named.
   */
  static readonly layerFrom = (paths: DisplayServerPaths): Layer.Layer<DisplayServer, never, FileSystem.FileSystem> =>
    Layer.effect(
      DisplayServer,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const owner: DisplayServerShape["owner"] = Effect.fn("DisplayServer.owner")(function* (
          display: XDisplay
        ): Effect.fn.Return<DisplayOwner> {
          const lock = paths.locks + "/.X" + display.number + "-lock"
          const socket = paths.sockets + "/X" + display.number
          const pidText = yield* fs.readFileString(lock).pipe(Effect.option)
          if (O.isNone(pidText)) return absent("no X server holds " + lock)
          const pid = Str.trim(pidText.value)
          if (!/^\d{1,10}$/.test(pid)) return absent(lock + " does not hold a process id")
          const info = yield* fs.stat(socket).pipe(Effect.option)
          if (O.isNone(info) || info.value.type !== "Socket") return absent("no X socket at " + socket)
          const executable = yield* fs.readLink(paths.processes + "/" + pid + "/exe").pipe(Effect.option)
          if (O.isNone(executable)) return absent("process " + pid + " in " + lock + " is not running or not readable")
          const commandLine = yield* fs.readFileString(paths.processes + "/" + pid + "/cmdline").pipe(Effect.option)
          if (O.isNone(commandLine)) return absent("the command line of process " + pid + " is not readable")
          const program = A.last(Str.split(executable.value, "/"))
          if (O.isNone(program) || Str.isEmpty(program.value))
            return absent("the executable of process " + pid + " has no name")
          return DisplayOwner.cases.Running.make({
            program: program.value,
            arguments: A.filter(Str.split(commandLine.value, "\u0000"), Str.isNonEmpty)
          })
        })
        return DisplayServer.of({ owner })
      })
    )

  /** Read this machine's `/tmp` lock files and `/proc`. */
  static readonly layer: Layer.Layer<DisplayServer, never, FileSystem.FileSystem> = DisplayServer.layerFrom(systemPaths)
}
