/**
 * `bun run beep guard`: the guard of one child of a check or a push, started by the CLI beside that child and never
 * typed. It ends the child's run if the CLI process that spawned it is killed outright, has that CLI end it if the
 * `bun run` that launched the CLI is, and reports when a surviving group cannot be proved to belong to the run.
 *
 * **Details**
 *
 * The group loads only the process table, the sender of signals and this command: one guard runs beside every
 * guarded child, so its start and its memory are kept small.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import type { ProcessSignals } from "../Check/ProcessSignals.service.ts"
import type { ProcessIdentity } from "../Check/ProcessTable.schema.ts"
import { StopSignal } from "../Check/ProcessTable.schema.ts"
import type { ProcUnreadable, ProcessTable } from "../Check/ProcessTable.service.ts"
import { keepGuard } from "./Guard.task.ts"
import { GuardOrder } from "./RunGuard.schema.ts"

/** The launcher the two flags name together, none when neither is given; one without the other is refused. */
const launcherOf = Effect.fnUntraced(function* (input: {
  readonly pid: O.Option<number>
  readonly start: O.Option<number>
}): Effect.fn.Return<O.Option<ProcessIdentity.Encoded>, CliError.MissingOption> {
  if (O.isSome(input.pid) && O.isSome(input.start))
    return O.some({ pid: input.pid.value, startTicks: input.start.value })
  if (O.isSome(input.pid)) return yield* CliError.MissingOption.make({ option: "launcher-start" })
  if (O.isSome(input.start)) return yield* CliError.MissingOption.make({ option: "launcher-pid" })
  return O.none()
})

/**
 * `guard` and its flags: the order its owner wrote as words (`guardWordsOf`), decoded and kept until the run ends.
 *
 * @category programs
 */
export const guardCommand = Command.make(
  "guard",
  {
    ownerPid: Flag.Int("owner-pid").pipe(Flag.withDescription("The pid of the CLI process whose death is watched for")),
    ownerStart: Flag.Int("owner-start").pipe(
      Flag.withDescription("The owner's start, in clock ticks after boot, which tells a reused pid apart")
    ),
    launcherPid: Flag.Int("launcher-pid").pipe(
      Flag.withDescription(
        "The pid of the bun run that launched the owner, if one did: its death makes the guard send the owner SIGTERM"
      ),
      Flag.optional
    ),
    launcherStart: Flag.Int("launcher-start").pipe(
      Flag.withDescription("The launcher's start, in clock ticks after boot; given with --launcher-pid or not at all"),
      Flag.optional
    ),
    targetPid: Flag.Int("target-pid").pipe(
      Flag.withDescription("The pid of the child to end, which leads its own process group")
    ),
    targetStart: Flag.Int("target-start").pipe(Flag.withDescription("The child's start, in clock ticks after boot")),
    signal: Flag.Literals("signal", StopSignal.literals).pipe(
      Flag.withDescription("The signal the child's normal interruption gets: SIGINT for turbo, SIGTERM for a step")
    ),
    graceMs: Flag.Int("grace-ms").pipe(
      Flag.withDescription("How long, in milliseconds, the child has to stop after that signal before SIGKILL")
    )
  },
  Effect.fnUntraced(function* (flags): Effect.fn.Return<
    void,
    S.SchemaError | CliError.MissingOption | ProcUnreadable | RepoError,
    ProcessTable | ProcessSignals
  > {
    const launcher = yield* launcherOf({ pid: flags.launcherPid, start: flags.launcherStart })
    const order = yield* S.decodeEffect(GuardOrder)({
      owner: { pid: flags.ownerPid, startTicks: flags.ownerStart },
      ...O.match(launcher, { onNone: () => ({}), onSome: (identity) => ({ launcher: identity }) }),
      target: { pid: flags.targetPid, startTicks: flags.targetStart },
      signal: flags.signal,
      grace: flags.graceMs
    })
    const end = yield* keepGuard(order)
    if (end === "UnverifiedGroup")
      return yield* RepoError.make({
        path: `process group ${order.target.pid}`,
        message: `Process group ${order.target.pid} has live members of uncertain ownership. Check the processes before cleanup.`
      })
  })
).pipe(
  Command.withShortDescription(
    "End a child of a check or a push whose own process was killed outright; not for typing"
  ),
  Command.withDescription(
    "Ends a child of a check or a push whose own process was killed outright, and has that process end it when the bun run that launched the process was. Started by the CLI beside each such child; not for typing."
  ),
  examples([
    {
      words:
        "--owner-pid 4100 --owner-start 91234 --target-pid 4180 --target-start 91240 --signal SIGINT --grace-ms 20000",
      does: "Watches process 4100 and, if it is killed, ends turbo's run under process 4180"
    },
    {
      words:
        "--owner-pid 4100 --owner-start 91234 --launcher-pid 4090 --launcher-start 91200 --target-pid 4180 --target-start 91240 --signal SIGINT --grace-ms 20000",
      does: "The same, and if the bun run 4090 that launched process 4100 is killed, sends 4100 SIGTERM"
    }
  ])
)
