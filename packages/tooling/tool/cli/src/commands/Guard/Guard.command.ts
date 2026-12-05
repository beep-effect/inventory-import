/**
 * `bun run beep guard`: the guard of one child of a check or a push, started by the CLI beside that child and never
 * typed. It ends the child's run if the CLI process that spawned it is killed outright, and stops on its own once the
 * run has ended.
 *
 * **Details**
 *
 * The group loads only the process table, the sender of signals and this command: one guard runs beside every
 * guarded child, so its start and its memory are kept small.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import type { ProcessSignals } from "../Check/ProcessSignals.service.ts"
import { StopSignal } from "../Check/ProcessTable.schema.ts"
import type { ProcUnreadable, ProcessTable } from "../Check/ProcessTable.service.ts"
import { keepGuard } from "./Guard.task.ts"
import { GuardOrder } from "./RunGuard.schema.ts"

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
    S.SchemaError | ProcUnreadable,
    ProcessTable | ProcessSignals
  > {
    const order = yield* S.decodeUnknownEffect(GuardOrder)({
      owner: { pid: flags.ownerPid, startTicks: flags.ownerStart },
      target: { pid: flags.targetPid, startTicks: flags.targetStart },
      signal: flags.signal,
      grace: flags.graceMs
    })
    yield* keepGuard(order)
  })
).pipe(
  Command.withShortDescription(
    "End a child of a check or a push whose own process was killed outright; not for typing"
  ),
  Command.withDescription(
    "Ends a child of a check or a push whose own process was killed outright. Started by the CLI beside each such child; not for typing."
  ),
  example({
    words:
      "--owner-pid 4100 --owner-start 91234 --target-pid 4180 --target-start 91240 --signal SIGINT --grace-ms 20000",
    does: "Watches process 4100 and, if it is killed, ends turbo's run under process 4180"
  })
)
