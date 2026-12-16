/**
 * Runs a forwarded CLI with every word after its group, from its package's folder, its output and input the terminal's
 * own: `bun run beep app db reset --help` prints the app's help, and a dev server it starts reads Ctrl-C as it would
 * from its own `package.json` line. Its exit code becomes `beep`'s.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { forwardTargets } from "./Forward.data.ts"
import type { Forwarded } from "./Forward.schema.ts"
import { ForwardFailed } from "./Forward.schema.ts"

/** A call to forward: the CLI it goes to, and every word after its group. */
type ForwardCall = { readonly cli: Forwarded; readonly args: ReadonlyArray<string> }

/**
 * Hands `args` to the CLI `cli` names and waits for it: 0 ends well, any other code fails with `ForwardFailed`, which
 * prints nothing more.
 *
 * **Details**
 *
 * Forwarding to `map` runs its entry from the repository root. Every other CLI runs in its own folder: forwarding
 * `db reset` runs those arguments through the inventory app’s CLI in its workspace.
 *
 * @category programs
 */
export const forward = Effect.fn("Forward.run")(function* ({
  cli,
  args
}: ForwardCall): Effect.fn.Return<
  void,
  RepoError | ForwardFailed,
  Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const repo = yield* Repo
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const target = forwardTargets[cli]
  const folder = repo.join(repo.root, target.folder)
  const entry = repo.join(folder, target.entry)
  if (!(yield* repo.exists(entry)))
    return yield* RepoError.make({
      path: entry,
      message: `beep ${cli} hands its words to ${target.folder}/${target.entry}, which is not there.`
    })
  const handle = yield* spawner
    .spawn(
      ChildProcess.make("bun", [entry, ...args], {
        cwd: cli === "map" ? repo.root : folder,
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
        extendEnv: true
      })
    )
    .pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: entry, message: `beep ${cli} could not start bun: ${Formatter.format(cause)}` })
      )
    )
  const code = yield* handle.exitCode.pipe(
    Effect.mapError((cause) =>
      RepoError.make({
        path: entry,
        message: `beep ${cli} ended without an exit code, stopped by a signal: ${cause.message}`
      })
    )
  )
  if (code !== 0) return yield* ForwardFailed.make({ cli, code })
})
