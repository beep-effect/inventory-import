/**
 * The rules for reaching a running T3 server when the T3 CLI on disk cannot: a refusal that says the server owns the
 * database, and the running server's own CLI found in the process list; and the CLI's words for a missing thread.
 *
 * **Details**
 *
 * Must not break: the T3 desktop app updates its AppImage on disk while the app it started keeps running, so the
 * `t3` command then runs a newer build that refuses to touch the running server's database. The running app's own
 * build sits in the folder its AppImage is mounted at, and its CLI reaches that server. Only a process of the desktop
 * app or of `t3 serve` names that folder; a CLI run that has since ended names nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

/** The name of the program inside a mounted T3 AppImage. */
const program = "/t3code"

/**
 * Whether a refusal of the T3 CLI says that a running server owns the database it would change.
 *
 * @category predicates
 */
export const serverOwnsDatabase = (said: string): boolean => Str.includes("ServerOwnsDatabaseError")(said)

/** The T3 CLI's sentence for a thread id its server does not hold, at the start of a line. */
const missingThread = /^Thread \S+ is no longer available\. Thread ids belong to one environment\b/mu

/**
 * Whether a refusal of the T3 CLI confirms that the thread it was asked for is missing.
 *
 * **Details**
 *
 * Must not break: any other words are no confirmation, so a CLI that changes this sentence is asked again later and
 * no thread is taken for gone.
 *
 * @category predicates
 */
export const threadIsMissing = (said: string): boolean => missingThread.test(said)

/** The flag of `t3 thread send` that gives a busy thread the message inside its running turn. */
const steerFlag = /(?:^|\s)--steer\b/u

/**
 * Whether the T3 CLI's `thread send --help` offers `--steer`, which a build before the flag does not.
 *
 * @category predicates
 */
export const sendSteers = (help: string): boolean => steerFlag.test(help)

/** The folder a process of a mounted T3 AppImage runs from, when the line is the running server's. */
const serverMountOf = (line: string): O.Option<string> => {
  const words = A.filter(Str.split(Str.trim(line), " "), Str.isNonEmpty)
  return pipe(
    A.head(words),
    O.filter((first) => Str.includes("/.mount_T3-")(first) && Str.endsWith(program)(first)),
    O.filter(
      () =>
        A.some(words, Str.includes("/apps/desktop/")) ||
        (A.some(words, Str.endsWith("/bin.mjs")) && A.contains(words, "serve"))
    ),
    O.map((first) => Str.slice(0, Str.length(first) - Str.length(program))(first))
  )
}

/**
 * The folder the running T3 server's AppImage is mounted at, read from the lines of `ps -eo args=`: the first line of
 * the desktop app or of `t3 serve` run from a mounted AppImage.
 *
 * @category getters
 */
export const runningServerMount = (processes: string): O.Option<string> =>
  A.findFirst(Str.split(processes, "\n"), serverMountOf)

/**
 * The program and the first argument that run the CLI of the T3 build mounted at `mount`.
 *
 * @category constructors
 */
export const mountedCli = (mount: string): readonly [string, string] => [
  `${mount}${program}`,
  `${mount}/resources/app.asar/apps/server/dist/bin.mjs`
]
