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
import * as O from "effect/Option"
import * as Str from "effect/String"

import { FileType } from "@beep/schema/FileType"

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
  static readonly makeFrom = Effect.fnUntraced(function* (
    paths: DisplayServerPaths
  ): Effect.fn.Return<DisplayServerShape, never, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    // The process id in the display's lock file.
    const pidIn = (lock: string): Effect.Effect<string, string> =>
      fs.readFileString(lock).pipe(
        Effect.mapBoth({ onFailure: () => "no X server holds " + lock, onSuccess: Str.trim }),
        Effect.filterOrFail(
          (pid) => /^\d{1,10}$/.test(pid),
          () => lock + " does not hold a process id"
        )
      )
    // The display's socket, which must be one.
    const socketAt = (socket: string): Effect.Effect<void, string> =>
      fs.stat(socket).pipe(
        Effect.mapError(() => "no X socket at " + socket),
        Effect.filterOrFail(
          (info) => FileType.is.Socket(info.type),
          () => "no X socket at " + socket
        ),
        Effect.asVoid
      )
    // The program and command line of the process that holds the lock.
    const processOf = Effect.fnUntraced(function* (input: {
      readonly pid: string
      readonly lock: string
    }): Effect.fn.Return<DisplayOwner, string> {
      const { pid, lock } = input
      const executable = yield* fs
        .readLink(paths.processes + "/" + pid + "/exe")
        .pipe(Effect.mapError(() => "process " + pid + " in " + lock + " is not running or not readable"))
      const commandLine = yield* fs
        .readFileString(paths.processes + "/" + pid + "/cmdline")
        .pipe(Effect.mapError(() => "the command line of process " + pid + " is not readable"))
      const program = A.last(Str.split(executable, "/")).pipe(O.filter(Str.isNonEmpty))
      if (O.isNone(program)) return yield* Effect.fail("the executable of process " + pid + " has no name")
      return DisplayOwner.cases.Running.make({
        program: program.value,
        arguments: A.filter(Str.split(commandLine, "\u0000"), Str.isNonEmpty)
      })
    })
    const owner: DisplayServerShape["owner"] = Effect.fn("DisplayServer.owner")(function* (
      display: XDisplay
    ): Effect.fn.Return<DisplayOwner> {
      const lock = paths.locks + "/.X" + display.number + "-lock"
      return yield* pidIn(lock).pipe(
        Effect.tap(() => socketAt(paths.sockets + "/X" + display.number)),
        Effect.flatMap((pid) => processOf({ pid, lock })),
        Effect.catch((reason) => Effect.succeed(absent(reason)))
      )
    })
    return DisplayServer.of({ owner })
  })

  /** Read this machine's `/tmp` lock files and `/proc`. */
  static readonly make: Effect.Effect<DisplayServerShape, never, FileSystem.FileSystem> =
    DisplayServer.makeFrom(systemPaths)
}
