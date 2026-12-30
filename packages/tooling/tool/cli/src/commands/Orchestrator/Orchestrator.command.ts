/**
 * `orchestrator who`, `claim`, `renew`, `release`, `handover`, `register`, `route`, `sweep`, `ready`, `tell` and `timer`: the one
 * record of who holds the orchestrator role and the units it coordinates, on the ref `roleRef` of `origin`, the owner of
 * a pull request, the picture of every open pull request, the ones ready to merge, the red jobs told to their owners, and the timers that run
 * the sweep and the tell.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, out } from "../../Report.schema.ts"
import { PrNumber, SessionKey } from "../Pr/Provenance.schema.ts"
import { localLaunch } from "./AgentRouting.task.ts"
import {
  orchestratorClaim,
  orchestratorHandover,
  orchestratorRegisterAdd,
  orchestratorRegisterConvert,
  orchestratorRegisterList,
  orchestratorRegisterRetire,
  orchestratorRelease,
  orchestratorRenew,
  orchestratorWho
} from "./Orchestrator.task.ts"
import { readyLines } from "./Ready.rules.ts"
import { orchestratorQueue, orchestratorReady } from "./Ready.task.ts"
import { roleSentence } from "./Role.rules.ts"
import {
  MachineName,
  RegisterAddress,
  RegisterKind,
  RegisterState,
  RegisterText,
  RegisterUnitId
} from "./Role.schema.ts"
import { routeSentence } from "./Route.rules.ts"
import { orchestratorRoute } from "./Route.task.ts"
import { ModelSlug, ProviderInstance } from "./Successor.schema.ts"
import { sweepLines } from "./Sweep.rules.ts"
import { orchestratorSweep } from "./Sweep.task.ts"
import { tellLines } from "./Tell.rules.ts"
import { orchestratorTell } from "./Tell.task.ts"
import { deliveryLines } from "./Wake.rules.ts"
import { TimerName } from "./Wake.schema.ts"
import { orchestratorDeliver, orchestratorTimerInstall, orchestratorTimerStatus } from "./Wake.task.ts"

const say = emit(roleSentence)

/**
 * `orchestrator who`.
 *
 * @category programs
 */
export const orchestratorWhoCommand = Command.make("who", {}, () => Effect.flatMap(orchestratorWho(), say)).pipe(
  Command.withShortDescription("Who holds the orchestrator role now: the session, its thread and its machine"),
  Command.withDescription(
    "Read the role's record from `refs/beep/orchestrator` on origin and print who holds the orchestrator role: the session's title, its T3 thread, its harness session, its model, its machine and when its lease lapses; or that the record is empty, released or lapsed, and that any session may claim. A session reports to the thread this prints, never to one it remembers (goals/orchestrate). Writes nothing"
  ),
  example({ does: "Prints the holder and when its lease lapses" })
)

/**
 * Takes the orchestrator role for this session when the record is empty, released or lapsed, or names who holds it.
 *
 * @category programs
 */
export const orchestratorClaimCommand = Command.make("claim", {}, () => Effect.flatMap(orchestratorClaim, say)).pipe(
  Command.withShortDescription("Hold the orchestrator role, when the record is empty, released or lapsed"),
  Command.withDescription(
    "Claim the orchestrator role for this session, found as the provenance footer finds it. A claim wins on an empty record, a released one, or a lease that lapsed (no renewal for twice the sweep's interval, 60 minutes), and writes the next generation as one commit on the tip it read, pushed without force; it is refused with the holder's name otherwise. When another session wrote first, it reads the record that won and writes nothing: if that record still refuses the claim, the refusal names its holder; if it would allow it (released or lapsed in between), it says only that the record moved, and the command is run again. The holder's own claim renews its lease"
  ),
  example({ does: "Takes the role, or names who holds it" })
)

/**
 * `orchestrator renew`.
 *
 * @category programs
 */
export const orchestratorRenewCommand = Command.make("renew", {}, () => Effect.flatMap(orchestratorRenew, say)).pipe(
  Command.withShortDescription("Renew the holder's lease; refused for any other session"),
  Command.withDescription(
    "Renew this session's lease on the orchestrator role, at each sweep. Refused, naming the holder, when this session does not hold the current generation: a holder whose lease lapsed and was claimed by another is fenced"
  ),
  example({ does: "Renews the lease for another 60 minutes" })
)

/**
 * `orchestrator release`.
 *
 * @category programs
 */
export const orchestratorReleaseCommand = Command.make("release", {}, () =>
  Effect.flatMap(orchestratorRelease, say)
).pipe(
  Command.withShortDescription("Let the orchestrator role go; refused for any session but the holder"),
  Command.withDescription(
    "Release the orchestrator role held by this session, so any session may claim the next generation at once. Refused, naming the holder, when this session does not hold the current generation"
  ),
  example({ does: "Lets the role go" })
)

/**
 * `orchestrator handover`.
 *
 * @category programs
 */
export const orchestratorHandoverCommand = Command.make(
  "handover",
  {
    to: Flag.String("to").pipe(Flag.withDescription("The T3 thread that takes the role"), Flag.withSchema(SessionKey)),
    machine: Flag.String("machine").pipe(
      Flag.withDescription("The machine that thread runs on, as uname -n prints it"),
      Flag.withSchema(MachineName),
      Flag.withDefault("unknown")
    )
  },
  (flags) => Effect.flatMap(orchestratorHandover({ thread: flags.to, machine: flags.machine }), say)
).pipe(
  Command.withShortDescription("Hand the orchestrator role to another thread; refused for any session but the holder"),
  Command.withDescription(
    "Write the thread named by --to as the holder of the next generation, in one commit on the tip read, with the sweep's interval unchanged and this session as its predecessor. The successor then runs `orchestrator claim`, which fills in its title, harness, model and machine and renews its lease; it has one whole lease to do so. Refused, naming the holder, when this session does not hold the current generation"
  ),
  example({ words: "--to <thread> --machine <machine>", does: "Hands the role to that thread" })
)

const unitIdFlag = Flag.String("id").pipe(
  Flag.withDescription("The unit's name in the register: letters, digits, ., _ and -"),
  Flag.withSchema(RegisterUnitId)
)

const kindFlag = Flag.Literals("kind", RegisterKind.literals).pipe(
  Flag.withDescription(
    "What the unit is: thread (a T3 thread, a lane before its pull request), child-task, background-job, timer or scheduled-task"
  )
)

const addressFlag = Flag.String("address").pipe(
  Flag.withDescription(
    "Where the unit is reached: a T3 thread id, a task id, a systemd unit or a scheduled task's id; never an environment id or a host address"
  ),
  Flag.withSchema(RegisterAddress)
)

const unitMachineFlag = Flag.String("machine").pipe(
  Flag.withDescription("The machine the unit runs on, as uname -n prints it"),
  Flag.withSchema(MachineName)
)

const stateFlag = Flag.Literals("state", RegisterState.literals).pipe(
  Flag.withDescription("Where the unit stands: running, waiting or stopped")
)

const waitsOnFlag = Flag.String("waits-on").pipe(
  Flag.withDescription("What the unit waits on, in one public line"),
  Flag.withSchema(RegisterText),
  Flag.optional
)

const orphanPlanFlag = Flag.String("orphan-plan").pipe(
  Flag.withDescription("What to do when nobody can reach the unit, in one public line"),
  Flag.withSchema(RegisterText),
  Flag.optional
)

/**
 * `orchestrator register add`.
 *
 * @category programs
 */
export const orchestratorRegisterAddCommand = Command.make(
  "add",
  {
    id: unitIdFlag,
    kind: kindFlag,
    address: addressFlag,
    machine: unitMachineFlag,
    owns: Flag.String("owns").pipe(
      Flag.withDescription("What the unit owns, in one public line"),
      Flag.withSchema(RegisterText)
    ),
    state: stateFlag.pipe(Flag.withDefault("running")),
    waitsOn: waitsOnFlag,
    orphanPlan: orphanPlanFlag
  },
  (flags) =>
    Effect.flatMap(
      orchestratorRegisterAdd({
        id: flags.id,
        kind: flags.kind,
        address: flags.address,
        machine: flags.machine,
        owns: flags.owns,
        state: flags.state,
        waitsOn: flags.waitsOn,
        orphanPlan: flags.orphanPlan
      }),
      say
    )
).pipe(
  Command.withShortDescription("Add a unit no pull request names to the register; the holder only"),
  Command.withDescription(
    "Add a unit the orchestrator coordinates that no pull request names (a lane before its pull request, a child task, a background job, a timer, a scheduled wake) to the register in the role's record, as one commit on the tip read. Its last contact is now. Refused without --orphan-plan, since a unit's first row says what to do when nobody can reach it; refused when the register already has a unit of that name; refused, naming the holder, when this session does not hold the current generation. The record is public: no free text may hold a web address, a host address or a token"
  ),
  example({
    words: '--id <name> --kind thread --address <thread> --machine <machine> --owns "<what>" --orphan-plan "<plan>"',
    does: "Adds the unit to the register"
  })
)

/**
 * `orchestrator register list`.
 *
 * @category programs
 */
export const orchestratorRegisterListCommand = Command.make("list", {}, () =>
  Effect.flatMap(orchestratorRegisterList(), say)
).pipe(
  Command.withShortDescription("List the units in the register, one line each"),
  Command.withDescription(
    "Read the role's record from origin and print each unit in its register: its name, kind, address and machine, where it stands, what it owns and waits on, when it was last heard from, and its orphan plan. Writes nothing"
  ),
  example({ does: "Lists the register" })
)

/**
 * `orchestrator register retire`.
 *
 * @category programs
 */
export const orchestratorRegisterRetireCommand = Command.make("retire", { id: unitIdFlag }, (flags) =>
  Effect.flatMap(orchestratorRegisterRetire(flags.id), say)
).pipe(
  Command.withShortDescription("Take a unit that ended out of the register; the holder only"),
  Command.withDescription(
    "Take the unit named by --id out of the register, as one commit on the tip read; the ref's history keeps its row. Refused when the register has no such unit, and refused, naming the holder, when this session does not hold the current generation"
  ),
  example({ words: "--id <name>", does: "Retires the unit" })
)

/**
 * `orchestrator register convert`.
 *
 * @category programs
 */
export const orchestratorRegisterConvertCommand = Command.make(
  "convert",
  {
    id: unitIdFlag,
    kind: kindFlag.pipe(Flag.optional),
    address: addressFlag.pipe(Flag.optional),
    machine: unitMachineFlag.pipe(Flag.optional),
    state: stateFlag.pipe(Flag.optional),
    waitsOn: waitsOnFlag,
    orphanPlan: orphanPlanFlag
  },
  (flags) =>
    Effect.flatMap(
      orchestratorRegisterConvert({
        id: flags.id,
        kind: flags.kind,
        address: flags.address,
        machine: flags.machine,
        state: flags.state,
        waitsOn: flags.waitsOn,
        orphanPlan: flags.orphanPlan
      }),
      say
    )
).pipe(
  Command.withShortDescription("Change where a unit is reached or where it stands; the holder only"),
  Command.withDescription(
    "Change the unit named by --id: the flags given replace its kind, address, machine, state, what it waits on or its orphan plan, the rest stay, and its last contact is now; one commit on the tip read. Convert a unit that would die with this session (a native sub-agent, a background shell) to a thread of its own before a handover. Refused when the register has no such unit, and refused, naming the holder, when this session does not hold the current generation"
  ),
  example({ words: "--id <name> --kind thread --address <thread>", does: "Moves the unit to a thread" })
)

/**
 * The `orchestrator register` group.
 *
 * @category programs
 */
export const orchestratorRegisterCommand = Command.make("register").pipe(
  Command.withShortDescription("The units the orchestrator coordinates that no pull request names"),
  Command.withDescription(
    "The register in the role's record: the units no pull request names (a lane before its pull request, a child task, a background job, a timer, a scheduled wake), each with where it is reached, what it owns, where it stands and its orphan plan. It moves with the role at a handover and a lapsed claim"
  ),
  example({ words: "list", does: "Lists the register" }),
  Command.withSubcommands(
    A.make(
      orchestratorRegisterAddCommand,
      orchestratorRegisterListCommand,
      orchestratorRegisterRetireCommand,
      orchestratorRegisterConvertCommand
    )
  )
)

/**
 * `orchestrator route <pr>`.
 *
 * @category programs
 */
export const orchestratorRouteCommand = Command.make(
  "route",
  {
    number: Argument.Int("number").pipe(
      Argument.withSchema(PrNumber),
      Argument.withDescription("The pull request's number")
    )
  },
  (args) => Effect.flatMap(orchestratorRoute(args.number), emit(routeSentence))
).pipe(
  Command.withShortDescription(
    "Who owns a pull request and how to reach it: from its provenance footer, else from the register"
  ),
  Command.withDescription(
    "Read pull request `<n>`'s provenance footer (the one `pr open` writes) and print each session it names: its part (opened or pushed), title, harness, session id and model, its T3 thread, the helper thread that did the work when the footer names one, its machine when the role's record knows it, and the literal call that reaches the thread, `t3_thread_send({ threadId, message })` or the `t3 thread send <thread> <message>` line. A session whose footer line names no T3 thread is said to have none; no thread is guessed. The call reaches the helper: `t3 thread show` looks the helper up first, and one that is deleted, archived or unreadable gives way to the root thread, in a line that says why; a helper that only could not be read stays when the root is gone. Any other thread that is deleted or archived is said to be gone, and no call is printed for it. A footer written when the root thread could not be looked up names the helper alone, and a line says its root is not known. When the pull request has no footer, an unreadable one or one naming no session, it reads the register in the role's record instead and prints the units whose owns names `#<n>`, saying so. The first line always says which source was used; no owner in either is said on standard error. Writes nothing"
  ),
  example({ words: "812", does: "Prints who owns pull request 812 and the call that reaches its thread" })
)

const bindingFlag = Flag.String("binding").pipe(
  Flag.withDescription("Report a conflict before launch if a binding harness model prevents the selected order"),
  Flag.withSchema(ModelSlug),
  Flag.optional
)

/**
 * Show the route before dispatching a domain brief or starting a successor.
 *
 * @category programs
 */
export const launchPlanCommand = Command.make(
  "launch-plan",
  {
    binding: bindingFlag,
    efficiency: Flag.Boolean("efficiency").pipe(
      Flag.withDescription("Include performance or efficiency among the requested outcomes"),
      Flag.withDefault(false)
    ),
    provider: Flag.String("provider").pipe(
      Flag.withDescription("Constrain selection to this provider instance"),
      Flag.withSchema(ProviderInstance),
      Flag.optional
    ),
    model: Flag.String("model").pipe(
      Flag.withDescription("Constrain selection to this model"),
      Flag.withSchema(ModelSlug),
      Flag.optional
    )
  },
  (flags) =>
    localLaunch(flags).pipe(
      Effect.flatMap((account) =>
        emit<Line>(identity)([
          out(
            `${account.provider} ${account.model} ${account.option} · ${account.model === "claude-fable-5-2" ? "native domain" : "direct brief"}`
          )
        ])
      )
    )
).pipe(
  Command.withDescription(
    "Show a new launch without sending the brief. For domain work choose the provider here before invoking the native agent. Include --efficiency for mixed performance requests."
  ),
  example({ words: "--efficiency", does: "Shows the route for reducing CI back-pressure" })
)

/**
 * Prints where every open pull request stands and, with `--deliver`, sends the report to the role's holder or starts a
 * successor when the lease has lapsed.
 *
 * @category programs
 */
export const orchestratorSweepCommand = Command.make(
  "sweep",
  {
    binding: bindingFlag,
    deliver: Flag.Boolean("deliver").pipe(
      Flag.withDescription(
        "Also send the report to the T3 thread of the role's holder with `t3 thread send`, read from the record now, unless nothing in it changed since the last one sent; renews nothing. When the `t3` on disk is a newer build than the running T3 server and refuses its database, the send goes through the running server's own CLI"
      ),
      Flag.withDefault(false)
    ),
    provider: Flag.String("provider").pipe(
      Flag.withDescription(
        "With --deliver, the T3 Code provider instance a successor thread is started on when the lease has lapsed"
      ),
      Flag.withSchema(ProviderInstance),
      Flag.optional
    ),
    model: Flag.String("model").pipe(
      Flag.withDescription("With --deliver, the model a successor thread runs when the lease has lapsed"),
      Flag.withSchema(ModelSlug),
      Flag.optional
    )
  },
  (flags) =>
    flags.deliver
      ? orchestratorDeliver({
          account: localLaunch(flags)
        }).pipe(Effect.flatMap((done) => emit<Line>(identity)(deliveryLines(done))))
      : Effect.flatMap(orchestratorSweep(), (report) => emit<Line>(identity)(sweepLines(report)))
).pipe(
  Command.withShortDescription(
    "Every open pull request as green, red introduced, red inherited, cancelled, conflicting, waiting on threads or running"
  ),
  Command.withDescription(
    "Read every open pull request once (one REST list: head, body, labels), their mergeability and unresolved review threads (one GraphQL query), the workflow runs on each head (one call a head, the newest run of each workflow speaking for it), main's last push run and last night run, and the role's record, and print one line per pull request: where it stands (conflicting, red introduced, red inherited when main's last push run shows every check of every red job red, in a job that held no check beside those, still running, cancelled and superseded, no run on its head, waiting on threads, or green), its owner as `orchestrator route` finds it, and the facts under that. Then the register's units not heard from for longer than the role's lease, the open pull requests per goal (a title or body naming goals/<slug>), and main's two runs. A red run's jobs are read only while main is red, at most ten a sweep; the others count as red introduced. With --deliver it then reads the role's record again and sends the report, its first line `Orchestrator sweep <instant>`, to the holder's T3 thread through the T3 CLI that T3CODE_CLI_PATH names (`t3 thread send <thread> -`, the text on standard input) and keeps what it sent in `<git common dir>/beep/swept.json`; a report that says what the last one sent to that thread said, its instant aside, is not sent while the holder's lease outlasts the next sweep by five minutes, and is sent after that so that the holder wakes and renews; an empty or released record or a lapsed lease is said and nothing is sent; a record that cannot be read, a holder with no thread, or a send the CLI refuses is said on standard error and the command fails; so is a report that was sent but could not be kept, which may be sent once more. For a lapse, select the available plan with most headroom in the first compatible tier (Astra medium, Neon, Fable medium, Opus high). Provider and model flags constrain selection together. A lapsed lease is then filled: unless the register holds a successor row for the next generation written less than one sweep's interval ago, it writes that row (address pending) on the tip it read, without force, then starts one T3 thread in this clone with `t3 thread start --title 'Orchestrator successor (generation N)' --provider <--provider> --model <--model> [--option <key=value>] . -`, whose message is `/orchestrate`, the lapsed record and its register, and the take-over procedure, then names the new thread in the row. A row write another session beat starts nothing; a start the CLI refuses is said on standard error and leaves the row pending for the next sweep after one interval. The sweep itself renews nothing, and the successor row is the only write to the role's record"
  ),
  examples([
    { does: "Prints the picture of every open pull request" },
    {
      words: "--deliver",
      does: "Prints the picture and sends it to the role's holder when it changed, or starts a successor"
    },
    {
      words: "--deliver --provider codex_gmail --model gpt-6.3-astra",
      does: "As --deliver, a successor on a ChatGPT plan"
    }
  ])
)

/**
 * Prints every open pull request as ready or with everything that blocks it and, with `--queue`, sends each ready one
 * through the merge gate.
 *
 * @category programs
 */
export const orchestratorReadyCommand = Command.make(
  "ready",
  {
    queue: Flag.Boolean("queue").pipe(
      Flag.withDescription(
        "Also send every ready pull request through the merge gate, one after another, reading each again just before; only for the session that holds the orchestrator role"
      ),
      Flag.withDefault(false)
    )
  },
  (flags) =>
    flags.queue
      ? orchestratorQueue()
      : Effect.flatMap(orchestratorReady(), (report) => emit<Line>(identity)(readyLines(report)))
).pipe(
  Command.withShortDescription("Every open pull request as ready to merge, or with everything that blocks it"),
  Command.withDescription(
    "Read every open pull request with all that decides whether it is ready (one GraphQL query, 5 points a page of ten, one more REST call for each pull request that renames a file or changes more than a hundred), main's last push run and last night run as the merge gate reads them, and the role's record, and print one line per pull request: ready at a head, or blocked with everything that blocks it and its owner as `orchestrator route` finds it. Ready means all of this: its branch is in this repository, not in a fork; it is open into main, not a draft, without the `hold` label, without a conflict and not in the merge queue already; its head has not left the merge queue unmerged, dropped or taken out by hand (a newer commit clears that, and a person who has read why can still send the same head with `bun run beep pr merge <n> --wait --head <sha>`); no review thread is unresolved; every check on its current head has ended and none is red or cancelled, commit statuses and other apps' checks included, where a run that a newer run of the same workflow on the head replaced does not count; CI has run on that head; it changes no file that FrozenFiles.data.ts freezes until a later time; and main's push run and night are not red, unless its body says it mends main (`Mends main: <job>`), as the gate itself decides. A read that fails or comes back in part makes a pull request not known, never ready. Then the merge queue's entries with their state, naming one GitHub marked UNMERGEABLE, main's two runs, and each freeze whose time has ended, which can be removed. Writes nothing without --queue. With --queue, only the session that holds the orchestrator role goes on; it prints the same list, then takes the ready pull requests one after another: it reads each again (1 point), leaves it when anything blocks it now, and otherwise runs what `bun run beep pr merge <n> --head <sha>` runs, the fence and the gate, with the head it has just read. It prints what was queued and what was refused in the gate's own words, goes on after a refusal and then exits 1, and does not wait for the merge queue. The holder runs it at a wake; no timer does"
  ),
  examples([
    { does: "Prints what is ready and what blocks the rest, and writes nothing" },
    { words: "--queue", does: "Prints the same, then submits each ready pull request through the merge gate" }
  ])
)

/**
 * Tells the owner of each open pull request the lines its red jobs refused with while the jobs are recent.
 *
 * @category programs
 */
export const orchestratorTellCommand = Command.make(
  "tell",
  {
    dryRun: Flag.Boolean("dry-run").pipe(
      Flag.withDescription(
        "Read GitHub as a pass does and print each message with the thread it would go to, and send and record nothing"
      ),
      Flag.withDefault(false)
    )
  },
  (flags) => Effect.flatMap(orchestratorTell({ dryRun: flags.dryRun }), (pass) => emit<Line>(identity)(tellLines(pass)))
).pipe(
  Command.withShortDescription(
    "Tell the owner of each open pull request the lines its red jobs refused with, so the owner need not ask GitHub for them"
  ),
  Command.withDescription(
    "One pass, on the machine the role's holder runs on (elsewhere, or with no holder, it says so and reads nothing): one GraphQL query (6 points a page of twenty-five, no steps asked for) finds the GitHub Actions jobs that ended red at their latest attempt on every open pull request's head, with each pull request's body and how many of its head's checks still run, whether the job's run has ended or not; the jobs not in the tell's record (`beep/told.ndjson` in the git common dir) that ended in the last hour are new. Owners whose thread is archived, or missing in the T3 CLI's own words, are left out, and when none is left it says that nobody can be reached, reads no log and records nothing. Before allocating log reads, it checks each distinct owner of those jobs once with `t3 thread show`, up to four at a time. Each pending request lookup has ten seconds. Each read of a log or of its annotations, the pull request and thread rechecks before each send, and the look at `thread send --help` get a separate ten seconds each. The send itself has no limit, since a message may have arrived when it is cut off. If any owner has pending requests or its count cannot be read, the whole pull request waits. It uses no log reads, sends no messages and records none of those jobs. They can age out of the hour untold. It reads the core quota (`gh api rate_limit`, which costs no call of it) and at most ten new jobs' logs, never more than half of the quota left and none while fewer than 3,000 core calls are left, since the core quota is what the gates share; the rest wait for the next pass. From each log (`gh api --allow-escape-sequences`, since `gh` refuses a log with colour codes otherwise) it keeps the failing step's output, the step that holds the log's first error, up to that step's last error, without the runner's echo of the command and its environment, time stamps, colours, blank lines or the lines that say something passed, and sends its first sixty lines with a count of the rest. A job of `.github/workflows/hold.yml` (`Not held`, red on purpose while a pull request carries the `hold` label) is never told. Job status reflects the initial query. Before each send it rechecks that the pull request is open at the same head. It checks the receiving thread again and skips that send unless it confirms zero pending requests. A question opened between that check and the send can still take the message as its answer. A sent message cannot be withdrawn. The owners are the T3 threads `orchestrator route` finds for the pull request (its provenance footer, else the register): the helper that did the work when the footer names one, and the root thread when the helper is deleted, archived or unreadable, which the message then says. Each gets one message through `t3 thread send <thread> -`, with `--steer` when the installed CLI's `thread send --help` offers it so a busy owner reads it inside its running turn, and queued as the thread's next turn when not: the pull request, how many of its checks still run, the request to fix everything in one push once the run has ended, how many red jobs the message leaves out, and each red job with its workflow, run and the lines. A pull request's jobs are recorded once every message reached its thread or none was found, and never told to it again; when a lookup or send fails, it is said on standard output as a skip, the pass still succeeds, and a later pass within the hour tries only the threads that did not get the message. The record is written after each pull request's messages, so a pass that is stopped keeps what it sent. A job whose log could not be read is neither told nor recorded, so a later pass reads it again while it is within the hour. `orchestrator timer install` runs it every minute"
  ),
  examples([
    { does: "Tells the owners of new red jobs, or says why nothing was read" },
    { words: "--dry-run", does: "Prints the messages a pass would send, and sends and records nothing" }
  ])
)

/**
 * Writes and enables the systemd user timers that send the sweep to the role's holder every half hour and run the tell
 * every minute.
 *
 * @category programs
 */
export const orchestratorTimerInstallCommand = Command.make(
  "install",
  {
    dryRun: Flag.Boolean("dry-run").pipe(
      Flag.withDescription("Print the unit files and the systemctl commands, and write and run nothing"),
      Flag.withDefault(false)
    ),
    only: Flag.Literals("only", TimerName.literals).pipe(
      Flag.withDescription(
        "Write and turn on this timer alone, and leave the other as it is: `tell` for the red jobs every minute, `sweep` for the report every half hour. Without it, both"
      ),
      Flag.optional
    )
  },
  (flags) => orchestratorTimerInstall(flags).pipe(Effect.flatMap(emit<Line>(identity)))
).pipe(
  Command.withShortDescription(
    "Install the systemd user timers that send the sweep to the role's holder every half hour and run the tell every minute"
  ),
  Command.withDescription(
    "Write beep-orchestrator-sweep.service and beep-orchestrator-sweep.timer into ~/.config/systemd/user: the service runs `bun run beep orchestrator sweep --deliver` once in the root of the clone install is run from, with mise's shims first on PATH and T3CODE_CLI_PATH carried over when set; the timer starts it every half hour and catches up a firing missed while the machine was off, and a pass still running after ten minutes is stopped so that the next one starts. Also beep-orchestrator-tell.service, which runs `bun run beep orchestrator tell` the same way, and beep-orchestrator-tell.timer, which starts it at the top of every minute to the second. A file whose text is already what install writes is left unchanged. Then `systemctl --user daemon-reload` and `systemctl --user enable --now` of both timers. With --only it writes, enables and starts the one timer named, and says that the other was left as it was: it turns nothing off. Run it from the clone the timers should use, never from a worktree that will be removed"
  ),
  examples([
    { words: "--only tell", does: "Turns on the timer that tells owners of red jobs, and leaves the sweep's as it is" },
    { words: "--dry-run", does: "Prints the unit files and the commands, and writes nothing" }
  ])
)

/**
 * Says whether the sweep's and the tell's timers are installed as install writes them and when they last and next
 * fire, and writes nothing.
 *
 * @category programs
 */
export const orchestratorTimerStatusCommand = Command.make("status", {}, () =>
  orchestratorTimerStatus().pipe(Effect.flatMap(emit<Line>(identity)))
).pipe(
  Command.withShortDescription(
    "Whether the sweep's and the tell's timers are installed as install writes them, and when they last and next fire"
  ),
  Command.withDescription(
    "Say whether each of the timers' unit files in ~/.config/systemd/user is missing, as install would write it from this clone, or different, then, for the sweep's and then the tell's, a plain line that says whether the timer is on or off, and `systemctl --user show` of the timer (ActiveState, LastTriggerUSec, NextElapseUSecRealtime) and of its service (ActiveState, Result, ExecMainStatus, ExecMainExitTimestamp). Writes nothing"
  ),
  example({ does: "Prints whether each timer is on, and its files and state" })
)

/**
 * Groups the commands for the systemd user timers that send the sweep to the role's holder and run the tell.
 *
 * @category programs
 */
export const orchestratorTimerCommand = Command.make("timer").pipe(
  Command.withShortDescription("The systemd user timers that send the sweep to the role's holder and run the tell"),
  Command.withDescription(
    "The systemd user timers that run `orchestrator sweep --deliver` every half hour and `orchestrator tell` every minute on the machine they are installed on, so the sweep reaches whoever holds the role, and a red job its owner, with nothing rebound at a handover"
  ),
  example({ words: "status", does: "Prints the timer's files and state" }),
  Command.withSubcommands(A.make(orchestratorTimerInstallCommand, orchestratorTimerStatusCommand))
)

/**
 * Groups the commands for the orchestrator role's record, the owner of a pull request, the sweep, the ready list, the
 * tell and the timers.
 *
 * @category programs
 */
export const orchestratorCommand = Command.make("orchestrator").pipe(
  Command.withDescription(
    "The one record of who holds the orchestrator role and the units it coordinates, on a ref of origin, the owner of a pull request, the sweep of every open pull request, the pull requests ready to merge, the red jobs told to their owners, and the timers that send the sweep to the holder and run the tell"
  ),
  example({ words: "--help", does: "Lists the orchestrator commands" }),
  Command.withSubcommands(
    A.make(
      orchestratorWhoCommand,
      orchestratorClaimCommand,
      orchestratorRenewCommand,
      orchestratorReleaseCommand,
      orchestratorHandoverCommand,
      orchestratorRegisterCommand,
      orchestratorRouteCommand,
      launchPlanCommand,
      orchestratorSweepCommand,
      orchestratorReadyCommand,
      orchestratorTellCommand,
      orchestratorTimerCommand
    )
  )
)
