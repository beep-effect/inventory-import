/**
 * Checks the proposed GitHub merge of the pushed commit and a newly fetched main. A scratch clone shares Git
 * objects with the source and owns the index, configuration and dependencies used by the checks. Its turbo steps
 * can read the workstation's shared cache. The receipt counts the tasks they replayed. The lease owns the clones,
 * the draft baseline and a separate short TMPDIR for the install and steps. Each run sweeps abandoned leases
 * before it starts and removes its own lease when it ends.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import type { LocalStage } from "../Check/CheckChanged.schema.ts"
import type { PushCheckout, PushVia } from "../Check/CheckRecord.schema.ts"
import {
  RunStart,
  RunSubject,
  TurboCounts,
  TurboNote,
  TurboRunCounts,
  noteWords,
  recordWidthOf
} from "../Check/CheckRecord.schema.ts"
import { CurrentRecording, coverRecording, recordedWhenGiven } from "../Check/CheckRecorder.service.ts"
import { CheckRunFailed } from "../Check/CheckSummary.schema.ts"
import { Width, hostVariables } from "../Check/HostBudget.schema.ts"
import type { HostBudget } from "../Check/HostBudget.service.ts"
import { keptRowsRefusal } from "../Pr/PushHook.rules.ts"
import { pushReplayLine, stepReplayLine, totalCounts } from "./PrePushCache.schema.ts"
import type { HeldLease } from "./PrePushLeases.schema.ts"
import { checkoutOf, sweepLines } from "./PrePushLeases.schema.ts"
import { PrePushLeases } from "./PrePushLeases.service.ts"
import type { PrePushStep } from "./PrePushPlan.task.ts"
import {
  asPush,
  prePushCache,
  prePushPlan,
  prepareStepCache,
  runPrePushStep,
  verifyPrePushWorkflows
} from "./PrePushPlan.task.ts"
import type { PrePushProcessResult } from "./PrePushProcess.task.ts"
import { mustPrePushProcess, prePushProcess } from "./PrePushProcess.task.ts"

type PrePushError = RepoError | Config.ConfigError | PlatformError.PlatformError
type Process = ChildProcessSpawner.ChildProcessSpawner
type CheckoutServices = Process | FileSystem.FileSystem
type PrePushServices = CheckoutServices | Path.Path | Repo | HostBudget | PrePushLeases

interface PushRow {
  readonly head: string
  readonly destination: string
}

const objectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const zero = /^0+$/

/** Whether both object IDs and the destination have Git's expected ref-record format. */
const validRefFields = ({
  head,
  destination,
  previous
}: {
  readonly head: string
  readonly destination: string
  readonly previous: string
}): boolean => objectId.test(head) && objectId.test(previous) && Str.startsWith("refs/")(destination)

const pushRows = Effect.fn("PrePush.rows")(function* (
  input: string
): Effect.fn.Return<ReadonlyArray<PushRow>, RepoError> {
  const lines = A.filter(Str.split("\n")(Str.trim(input)), Str.isNonEmpty)
  return yield* Effect.forEach(
    lines,
    Effect.fnUntraced(function* (line: string): Effect.fn.Return<PushRow, RepoError> {
      const [source, head, destination, previous, extra] = Str.split(" ")(line)
      if (
        Str.isEmpty(source) ||
        head === undefined ||
        destination === undefined ||
        previous === undefined ||
        extra !== undefined ||
        !validRefFields({ head, destination, previous })
      )
        return yield* RepoError.make({ path: "pre-push", message: "Git sent a malformed pre-push ref record." })
      return { head, destination }
    }),
    { concurrency: 1 }
  )
})

const isFeatureBranch = (destination: string) =>
  Str.startsWith("refs/heads/")(destination) &&
  destination !== "refs/heads/main" &&
  destination !== "refs/heads/reference" &&
  !Str.startsWith("refs/heads/release/")(destination)

const gitAt = (cwd: string) => (args: ReadonlyArray<string>) => mustPrePushProcess({ cwd, command: "git", args })

/** Fetches main into the lease's ref, which the lease's release deletes, and answers the commit it names. */
const prePushBase = Effect.fn("PrePush.fetchMain")(function* ({
  cwd,
  remote,
  ref
}: {
  readonly cwd: string
  readonly remote: string
  readonly ref: string
}): Effect.fn.Return<string, PrePushError, Process> {
  const transport = yield* Config.all({
    authSocket: Config.option(Config.String("SSH_AUTH_SOCK")),
    askPass: Config.option(Config.String("SSH_ASKPASS")),
    ssh: Config.option(Config.String("GIT_SSH")),
    sshCommand: Config.option(Config.String("GIT_SSH_COMMAND"))
  })
  yield* mustPrePushProcess({
    cwd,
    command: "git",
    args: [
      "fetch",
      "--quiet",
      "--no-tags",
      "--no-write-fetch-head",
      "--refmap=",
      "--",
      remote,
      `refs/heads/main:${ref}`
    ],
    env: {
      SSH_AUTH_SOCK: O.getOrUndefined(transport.authSocket),
      SSH_ASKPASS: O.getOrUndefined(transport.askPass),
      GIT_SSH: O.getOrUndefined(transport.ssh),
      GIT_SSH_COMMAND: O.getOrUndefined(transport.sshCommand),
      GIT_TERMINAL_PROMPT: "0"
    }
  })
  return yield* gitAt(cwd)(["rev-parse", "--verify", `${ref}^{commit}`])
})

/**
 * A shared clone of `from` at `into`, a folder of the lease, removed when the scope closes so a push of several heads
 * holds one checkout at a time.
 */
const clonedInto = Effect.fnUntraced(function* (input: {
  readonly from: string
  readonly into: string
}): Effect.fn.Return<string, PrePushError, CheckoutServices | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.acquireRelease(
    gitAt(input.from)([
      "clone",
      "--quiet",
      "--shared",
      "--no-checkout",
      "--no-tags",
      "--",
      input.from,
      input.into
    ]).pipe(Effect.as(input.into)),
    (folder) =>
      fs
        .remove(folder, { recursive: true, force: true })
        .pipe(
          Effect.catch((error) =>
            Console.error(
              `Publication cleanup: ${folder} could not be removed (${error.message}); the lease's end removes it.`
            )
          )
        ),
    { interruptible: true }
  )
})

/**
 * The sweep of leases whose process is gone, then this run's lease, before anything else of the run: the CLEANED line
 * when the sweep removed anything, a KEPT line naming each lease it could not prove gone or could not remove, and the
 * LEASE line.
 */
const leased = Effect.fnUntraced(function* (): Effect.fn.Return<HeldLease, RepoError, PrePushLeases | Scope.Scope> {
  const leases = yield* PrePushLeases
  const swept = yield* leases.sweep
  yield* Effect.forEach(
    sweepLines({ report: swept, what: "leftovers of pushes whose process is gone" }),
    (line) => Console.log(line),
    { concurrency: 1, discard: true }
  )
  const lease = yield* leases.open
  yield* Console.log(
    `LEASE ${lease.name} in ${lease.folder} (${O.getOrElse(lease.fileSystem, () => "file system not read")})`
  )
  return lease
})

/**
 * The line a passing head ends on: what passed, and in how many minutes. Over ten minutes it adds what to check: a
 * push this long can still be lost after its hook passes, which git shows as exit 141 or no ref update.
 *
 * @category formatting
 */
export const passLine = (input: {
  readonly destination: string
  readonly head: string
  readonly base: string
  readonly tree: string
  readonly remote: string
  readonly minutes: number
}): string => {
  const minutes = Math.max(0, Math.round(input.minutes))
  const line = `PASS preflight ${input.destination}: head=${input.head} base=${input.base} tree=${input.tree} in ${minutes} min`
  return input.minutes > 10
    ? `${line}. The check took over ten minutes. If git push now exits 141 or prints no ref update, the push was lost on its way to the remote all the same: run git ls-remote ${input.remote} ${input.destination} before pushing again.`
    : line
}

const checkTool = Effect.fn("PrePush.tool")(function* ({
  cwd,
  command,
  expected
}: {
  readonly cwd: string
  readonly command: string
  readonly expected: string
}): Effect.fn.Return<void, RepoError | Config.ConfigError, Process> {
  const actual = yield* mustPrePushProcess({ cwd, command, args: ["--version"] })
  if (actual !== expected)
    return yield* RepoError.make({
      path: command,
      message: `Use ${command} ${expected} from the checked tree's tool pins (found ${actual}).`
    })
})

const installCheckout = Effect.fn("PrePush.install")(function* ({
  cwd,
  lease
}: {
  readonly cwd: string
  readonly lease: HeldLease
}): Effect.fn.Return<void, PrePushError, CheckoutServices> {
  const fs = yield* FileSystem.FileSystem
  const bunVersion = yield* fs.readFileString(`${cwd}/.bun-version`)
  const bun = Str.trim(bunVersion)
  const toolVersions = yield* fs.readFileString(`${cwd}/.tool-versions`)
  const node = A.findFirst(Str.split("\n")(toolVersions), Str.startsWith("node "))
  if (O.isNone(node))
    return yield* RepoError.make({ path: ".tool-versions", message: "The prospective tree has no Node pin." })
  yield* checkTool({ cwd, command: "bun", expected: bun })
  yield* checkTool({ cwd, command: "node", expected: `v${Str.trim(Str.slice(5)(node.value))}` })
  yield* Console.log(
    `TOOLS Bun ${bun}, ${node.value}; checkouts in the lease folder ${lease.folder}, TMPDIR ${lease.tmp}`
  )
  const install = (directory: string) =>
    mustPrePushProcess({
      cwd: directory,
      command: "bun",
      args: ["install", "--frozen-lockfile"],
      env: R.singleton("TMPDIR", lease.tmp),
      live: true
    })
  yield* install(cwd)
  if (yield* fs.exists(`${cwd}/scratchpad/bun.lock`)) yield* install(`${cwd}/scratchpad`)
})

/** Where a push's step runs and which of the push's steps it is. */
interface StepPlace {
  readonly cwd: string
  readonly root: string
  readonly head: string
  readonly step: PrePushStep
  readonly index: number
  readonly of: number
  readonly checkout: PushCheckout
  readonly cacheEnv: R.ReadonlyRecord<string, string>
  readonly tmp: string
  readonly capture?: boolean
}

/** Turbo's counts of the run summaries that appeared in `<cwd>/.turbo/runs` since `before`, summed; none when none did. */
const newCounts = Effect.fnUntraced(function* (input: {
  readonly cwd: string
  readonly before: ReadonlyArray<string>
}): Effect.fn.Return<O.Option<TurboCounts>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const folder = `${input.cwd}/.turbo/runs`
  const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => A.empty<string>()))
  const appeared = A.filter(names, (name) => Str.endsWith(".json")(name) && !A.contains(input.before, name))
  const counts = yield* Effect.forEach(
    appeared,
    (name) =>
      fs.readFileString(`${folder}/${name}`).pipe(
        Effect.map((text) => O.map(TurboRunCounts.FromJson.decodeOption(text), (run) => run.execution)),
        Effect.orElseSucceed(() => O.none<TurboCounts>())
      ),
    { concurrency: 1 }
  )
  return totalCounts(A.getSomes(counts))
})

/** What one step answered, and turbo's counts of the run summaries it wrote; none when it wrote none. */
interface StepOutcome {
  readonly answer: PrePushProcessResult
  readonly counts: O.Option<TurboCounts>
}

/**
 * A step's widths as the hook gives them: its ceilings, the most its turbo run may use. The step's runner chooses
 * within them and records nothing of its own inside the push, so the record keeps what the hook allowed.
 */
const stepNote = (input: { readonly step: PrePushStep; readonly counts: O.Option<TurboCounts> }): TurboNote => {
  const ceilings = O.fromNullishOr(input.step.ceilings)
  return TurboNote.make({
    words: noteWords(input.step.args),
    turbo: O.map(ceilings, (each) =>
      recordWidthOf(Width.cases.Ceiling.make({ variable: hostVariables.turboCeiling, count: each.turbo }))
    ),
    vitest: ceilings.pipe(
      O.flatMap((each) => each.vitest),
      O.map((count) => recordWidthOf(Width.cases.Ceiling.make({ variable: hostVariables.vitestCeiling, count })))
    ),
    runs: O.none(),
    counts: input.counts
  })
}

/**
 * Runs one step of a push and counts what its turbo replayed: the run summaries that appeared in the checkout while it
 * ran, summed, and said in its REPLAYED line. When the push is being recorded the step is a recorded run of its own, a
 * part of the push, with those counts noted to the step and to the push, and a step that exits non-zero is recorded
 * as failed with its code. The step's child is told not to record (`runPrePushStep`), so nothing is counted twice.
 */
const recordedStep = Effect.fnUntraced(function* (
  place: StepPlace
): Effect.fn.Return<StepOutcome, PrePushError, CheckoutServices> {
  const { cwd, step } = place
  const fs = yield* FileSystem.FileSystem
  const cache = yield* prePushCache()
  const before = yield* fs.readDirectory(`${cwd}/.turbo/runs`).pipe(Effect.orElseSucceed(() => A.empty<string>()))
  const counted = Effect.gen(function* () {
    const answer = yield* runPrePushStep({
      cwd,
      step,
      tmp: place.tmp,
      cacheEnv: place.cacheEnv,
      capture: place.capture === true
    })
    const counts = yield* newCounts({ cwd, before })
    if (O.isSome(counts)) yield* Console.log(stepReplayLine({ step: step.name, counts: counts.value, cache }))
    return { answer, counts }
  })
  const push = yield* CurrentRecording
  if (O.isNone(push)) return yield* counted
  const answered = yield* Ref.make(O.none<StepOutcome>())
  const measured = Effect.gen(function* () {
    const outcome = yield* counted
    yield* Ref.set(answered, O.some(outcome))
    const note = stepNote({ step, counts: outcome.counts })
    // When the step's own Started line could not be written, the current recording is still the push's.
    const own = yield* CurrentRecording
    if (O.isSome(own) && own.value.id !== push.value.id) yield* own.value.note(note)
    yield* push.value.note(note)
    if (outcome.answer.code !== 0) return yield* CheckRunFailed.make({ code: outcome.answer.code })
    return outcome
  })
  return yield* measured.pipe(
    recordedWhenGiven(
      RunStart.make({
        subject: RunSubject.cases.PushStep.make({
          push: push.value.id,
          step: step.name,
          index: place.index,
          of: place.of,
          checkout: place.checkout
        }),
        args: step.args,
        where: O.some({ worktree: place.root, commit: O.some(place.head) })
      })
    ),
    Effect.catchTag("CheckRunFailed", (failed) =>
      answered.pipe(
        Ref.get,
        Effect.map(
          O.getOrElse((): StepOutcome => ({ answer: { code: failed.code, stdout: "", stderr: "" }, counts: O.none() }))
        )
      )
    )
  )
})

interface DraftEvidence {
  readonly repair: string
  readonly destination: string
  readonly receipt: string
}

const draftRequest = Effect.gen(function* () {
  const repair = yield* Config.option(Config.String("BEEP_DRAFT_REPAIR"))
  if (O.isNone(repair)) return O.none<DraftEvidence>()
  const request = yield* Config.all({
    destination: Config.String("BEEP_DRAFT_REF"),
    receipt: Config.String("BEEP_DRAFT_RECEIPT")
  })
  return O.some({ repair: repair.value, ...request })
})

// CheckRunner labels the failing Turbo tasks and prints their diagnostics separately from timings and cache metadata.
const diagnostic = ({ cwd, output }: { readonly cwd: string; readonly output: string }): string => {
  const sections = A.fromIterable(
    Str.matchAll(/(?:^|\n)Check failures\n([\s\S]*?)\n[0-9]+ of [0-9]+ tasks failed/g)(output)
  )
  return A.join(
    A.flatMap(sections, (section) => {
      const lines = Str.split("\n")(Str.replaceAll(cwd, "<checkout>")(section[1] ?? ""))
      return A.filter(lines, (line) => !/^  (?:cache (?:miss|hit|bypass)|log: \.turbo\/)/.test(line))
    }),
    "\n"
  )
}

/**
 * What the draft path says of a step that failed on the prospective merge, once it has run on untouched main: its
 * receipt when it exited 1 on both with the same diagnostic from the check's runner, and a refusal naming the step
 * otherwise.
 *
 * **Details**
 *
 * A refusal comes from a different exit, a different diagnostic, none to compare, or a step that is not `draftable`:
 * one a draft refused before its turbo run went through the check's runner is refused still.
 *
 * @category formatting
 */
export const draftVerdict = (input: {
  readonly step: PrePushStep
  readonly base: string
  readonly merged: { readonly cwd: string; readonly result: PrePushProcessResult }
  readonly main: { readonly cwd: string; readonly result: PrePushProcessResult }
}): Result.Result<string, RepoError> => {
  const { step, base, merged, main } = input
  const mergedDiagnostic = diagnostic({ cwd: merged.cwd, output: merged.result.stderr })
  const baseDiagnostic = diagnostic({ cwd: main.cwd, output: main.result.stderr })
  if (
    step.draftable !== true ||
    merged.result.code !== 1 ||
    main.result.code !== merged.result.code ||
    !Str.isNonEmpty(mergedDiagnostic) ||
    baseDiagnostic !== mergedDiagnostic
  )
    return Result.fail(
      RepoError.make({
        path: step.name,
        message: `Draft refused: ${step.name} did not reproduce the same exit and diagnostic on untouched main ${base}.`
      })
    )
  return Result.succeed(`- ${step.name} exited ${merged.result.code} on both the prospective merge and untouched main. Each reported:

${A.join(
  A.map(Str.split("\n")(baseDiagnostic), (line) => `    ${line}`),
  "\n"
)}`)
}

const checkDraftSteps = Effect.fn("PrePush.draftSteps")(function* (input: {
  readonly cwd: string
  readonly root: string
  readonly head: string
  readonly base: string
  readonly steps: ReadonlyArray<PrePushStep>
  readonly draft: DraftEvidence
  readonly lease: HeldLease
}): Effect.fn.Return<ReadonlyArray<string>, PrePushError, Repo | CheckoutServices | Scope.Scope> {
  const { cwd, root, head, base, steps, draft, lease } = input
  const cacheEnv = yield* prepareStepCache(lease.tmp)
  const placeOf = (place: {
    readonly cwd: string
    readonly step: PrePushStep
    readonly checkout: PushCheckout
    readonly cacheEnv: R.ReadonlyRecord<string, string>
  }) => ({
    ...place,
    root,
    head,
    index:
      O.getOrElse(
        A.findFirstIndex(steps, (each) => each === place.step),
        () => 0
      ) + 1,
    of: steps.length,
    tmp: lease.tmp,
    capture: true
  })
  const attempted = yield* Effect.forEach(
    steps,
    (step) =>
      recordedStep(placeOf({ cwd, step, checkout: "Merge", cacheEnv })).pipe(
        Effect.map((outcome) => ({ step, result: outcome.answer }))
      ),
    { concurrency: 1 }
  )
  const failures = A.filter(attempted, ({ result }) => result.code !== 0)
  if (!A.isReadonlyArrayNonEmpty(failures)) return ["The prospective merge passed the local checks."]
  const baseline = yield* clonedInto({ from: cwd, into: lease.baseline })
  yield* gitAt(baseline)(["update-ref", "refs/remotes/origin/main", base])
  yield* gitAt(baseline)(["checkout", "--quiet", "--detach", base])
  yield* installCheckout({ cwd: baseline, lease })
  // Main's workflows are held to the fingerprints main holds, by main's own law: this push's own fingerprints name the
  // workflows it changes, which main does not have yet.
  yield* mustPrePushProcess({
    cwd: baseline,
    command: "bun",
    args: ["run", "--silent", "beep", "laws", "workflow-fingerprints"],
    env: R.singleton("TMPDIR", lease.tmp)
  })
  const controlCache = yield* prepareStepCache(lease.tmp)
  yield* Console.log(`UNTOUCHED MAIN ${base} for draft exception ${draft.repair}`)
  return yield* Effect.forEach(
    failures,
    Effect.fnUntraced(function* ({
      step,
      result
    }: {
      readonly step: PrePushStep
      readonly result: PrePushProcessResult
    }): Effect.fn.Return<string, PrePushError, CheckoutServices> {
      const control = yield* recordedStep(placeOf({ cwd: baseline, step, checkout: "Main", cacheEnv: controlCache }))
      return yield* Effect.fromResult(
        draftVerdict({ step, base, merged: { cwd, result }, main: { cwd: baseline, result: control.answer } })
      )
    }),
    { concurrency: 1 }
  )
})

/**
 * Runs a prospective merge's steps one after another in its checkout, stopping at the first that exits non-zero, and
 * answers turbo's counts of every step summed: how many tasks the push replayed, of how many.
 *
 * **Details**
 *
 * Each step that ran turbo says how many of its tasks it replayed. Inside a recorded push each step is a recorded run
 * of its own, a part of the push, with the turbo counts of the summaries it wrote noted to the step and to the push; a
 * failing step is recorded as failed with its exit code.
 *
 * @category programs
 */
export const checkGreenSteps = Effect.fn("PrePush.greenSteps")(function* ({
  cwd,
  root,
  head,
  steps,
  tmp
}: {
  readonly cwd: string
  readonly root: string
  readonly head: string
  readonly steps: ReadonlyArray<PrePushStep>
  readonly tmp: string
}): Effect.fn.Return<O.Option<TurboCounts>, PrePushError, CheckoutServices> {
  const cacheEnv = yield* prepareStepCache(tmp)
  const counts = yield* Effect.forEach(
    steps,
    Effect.fnUntraced(function* (
      step: PrePushStep,
      index: number
    ): Effect.fn.Return<O.Option<TurboCounts>, PrePushError, CheckoutServices> {
      const outcome = yield* recordedStep({
        cwd,
        root,
        head,
        step,
        index: index + 1,
        of: steps.length,
        checkout: "Merge",
        cacheEnv,
        tmp
      })
      if (outcome.answer.code !== 0)
        return yield* RepoError.make({ path: step.name, message: `${step.name} exited ${outcome.answer.code}` })
      return outcome.counts
    }),
    { concurrency: 1 }
  )
  return totalCounts(A.getSomes(counts))
})

/** What the checks of one prospective merge are given: where it is checked out, what it merges, and how it was asked. */
interface CheckoutUnderTest {
  readonly cwd: string
  readonly root: string
  readonly base: string
  readonly head: string
  readonly tree: string
  readonly destination: string
  readonly draft: O.Option<DraftEvidence>
  readonly lease: HeldLease
  readonly remote: string
  readonly started: number
  /** How much of the change it checks: the hook its first stage; `ci preflight` what it is asked. */
  readonly stage: LocalStage
}

/**
 * Tells the push's recording the paths the checked merge changes against main: what the push covers, paths only. A
 * diff git cannot give leaves the record without them, and the push goes on.
 */
const coverPush = Effect.fnUntraced(function* (input: {
  readonly cwd: string
  readonly base: string
}): Effect.fn.Return<void, never, ChildProcessSpawner.ChildProcessSpawner> {
  const diff = yield* prePushProcess({
    cwd: input.cwd,
    command: "git",
    args: ["diff", "--name-only", "-z", input.base, "HEAD", "--"]
  }).pipe(Effect.option)
  if (O.isNone(diff) || diff.value.code !== 0) return
  const changed = yield* readEntries(diff.value.stdout)
  yield* coverRecording(changed)
})

/** The checks of a prospective merge once it is checked out: the workflows, the install, the plan and its steps. */
const checkCheckout = Effect.fn("PrePush.checkout")(function* (
  checkout: CheckoutUnderTest
): Effect.fn.Return<void, PrePushError, Repo | CheckoutServices | Scope.Scope> {
  const { cwd, root, base, head, tree, destination, draft, lease } = checkout
  const fs = yield* FileSystem.FileSystem
  yield* coverPush({ cwd, base })
  yield* verifyPrePushWorkflows(cwd)
  yield* installCheckout({ cwd, lease })
  const steps = yield* prePushPlan({ cwd, base, stage: checkout.stage })
  if (O.isSome(draft)) {
    const receipts = yield* checkDraftSteps({ cwd, root, head, base, steps, draft: draft.value, lease })
    yield* fs.writeFileString(
      draft.value.receipt,
      A.join(
        [
          "## Draft publication evidence",
          "",
          `Shared repair: ${draft.value.repair}`,
          `Head: \`${head}\`. Base: \`${base}\`. Prospective tree: \`${tree}\`.`,
          "",
          ...receipts
        ],
        "\n"
      )
    )
    yield* Console.log(`DRAFT ONLY ${destination}: head=${head} base=${base} tree=${tree}`)
    return
  }
  const replayed = yield* checkGreenSteps({ cwd, root, head, steps, tmp: lease.tmp })
  const cache = yield* prePushCache()
  yield* Console.log(pushReplayLine({ counts: replayed, cache }))
  const now = yield* Clock.currentTimeMillis
  yield* Console.log(
    passLine({ destination, head, base, tree, remote: checkout.remote, minutes: (now - checkout.started) / 60_000 })
  )
})

const checkHead = Effect.fn("PrePush.head")(function* ({
  root,
  base,
  head,
  destination,
  via,
  lease,
  remote,
  started,
  stage,
  draft = O.none()
}: {
  readonly root: string
  readonly base: string
  readonly head: string
  readonly destination: string
  readonly via: PushVia
  readonly stage: LocalStage
  readonly lease: HeldLease
  readonly remote: string
  readonly started: number
  readonly draft?: O.Option<DraftEvidence>
}): Effect.fn.Return<void, PrePushError, Repo | CheckoutServices | Scope.Scope> {
  const cwd = yield* clonedInto({ from: root, into: checkoutOf({ lease, head }) })
  yield* gitAt(cwd)(["update-ref", "refs/remotes/origin/main", base])

  // An isolated clone has none of this checkout's merge drivers. This is the merge GitHub would ordinarily make.
  const merged = yield* prePushProcess({ cwd, command: "git", args: ["merge-tree", "--write-tree", base, head] })
  if (merged.code !== 0)
    return yield* RepoError.make({
      path: destination,
      message: `Cannot merge head ${head} with main ${base}.\n${merged.stdout}\n${merged.stderr}`
    })
  const tree = O.getOrElse(A.head(Str.split("\n")(merged.stdout)), () => "")
  if (!objectId.test(tree))
    return yield* RepoError.make({ path: destination, message: "git merge-tree did not report a tree." })
  const commit = yield* mustPrePushProcess({
    cwd,
    command: "git",
    args: ["-c", "commit.gpgSign=false", "commit-tree", tree, "-p", base, "-p", head, "-m", "Prospective PR merge"],
    env: {
      GIT_AUTHOR_NAME: "beep pre-push",
      GIT_AUTHOR_EMAIL: "beep-pre-push@localhost",
      GIT_COMMITTER_NAME: "beep pre-push",
      GIT_COMMITTER_EMAIL: "beep-pre-push@localhost"
    }
  })
  yield* gitAt(cwd)(["checkout", "--quiet", "--detach", commit])
  yield* Console.log(`PREFLIGHT ${destination}: head=${head} base=${base} tree=${tree}`)
  // The push is one recorded run from here (the hook's own process is its tree's root), each step a part of it.
  yield* checkCheckout({ cwd, root, base, head, tree, destination, draft, lease, remote, started, stage }).pipe(
    recordedWhenGiven(
      RunStart.make({
        subject: RunSubject.cases.Push.make({ via, destination, head, base }),
        args: [],
        where: O.some({ worktree: root, commit: O.some(head) })
      })
    )
  )
})

/** Whether a draft request names a branch other than the one feature branch the push updates. */
const draftElsewhere = (input: {
  readonly draft: O.Option<DraftEvidence>
  readonly heads: ReadonlyArray<PushRow>
}): boolean =>
  O.exists(input.draft, (draft) => input.heads.length !== 1 || input.heads[0]?.destination !== draft.destination)

/**
 * Runs the prospective merge checks for the exact commits in Git's stdin. One fetch pins main for the whole push.
 * A push of a kept ref (`main`, a `release/*` branch or a tag, sent or deleted) is refused first, whatever harness
 * ran it, unless `BEEP_KEPT_PUSH=1` says the repository owner runs it.
 *
 * @category programs
 */
export const prePush = Effect.fn("PrePush.hook")(function* ({
  input,
  remote
}: {
  readonly input: string
  readonly remote: string
}): Effect.fn.Return<void, PrePushError, PrePushServices> {
  const repo = yield* Repo
  const rows = yield* pushRows(input)
  const keptAllowed = yield* Config.option(Config.String("BEEP_KEPT_PUSH"))
  const kept = keptRowsRefusal(rows)
  if (O.isSome(kept) && !O.contains(keptAllowed, "1"))
    return yield* RepoError.make({ path: "pre-push", message: kept.value })
  const heads = A.filter(rows, ({ head, destination }) => !zero.test(head) && isFeatureBranch(destination))
  const draft = yield* draftRequest
  if (draftElsewhere({ draft, heads }))
    return yield* RepoError.make({
      path: "pre-push",
      message: "A draft request must update exactly its named feature branch."
    })
  if (!A.isReadonlyArrayNonEmpty(heads)) return
  // The push is one check run among the host's for its whole life, every step counted as it.
  yield* Effect.scoped(
    Effect.gen(function* () {
      const started = yield* Clock.currentTimeMillis
      const lease = yield* leased()
      const base = yield* prePushBase({ cwd: repo.root, remote, ref: lease.ref })
      const unique = A.dedupeWith(heads, (first, second) => first.head === second.head)
      yield* Effect.forEach(
        unique,
        ({ head, destination }) =>
          Effect.scoped(
            checkHead({
              root: repo.root,
              base,
              head,
              destination,
              via: "Hook",
              stage: "first",
              lease,
              remote,
              started,
              draft
            })
          ),
        { concurrency: 1, discard: true }
      )
      const duplicates = A.filter(heads, (row) => !A.contains(unique, row))
      yield* Effect.forEach(
        duplicates,
        ({ head, destination }) =>
          Console.log(
            `PASS preflight ${destination}: head=${head} base=${base} (same prospective tree checked for another ref in this push)`
          ),
        { concurrency: 1, discard: true }
      )
    }).pipe(asPush)
  )
})

/**
 * Runs the check explicitly for a commit resolved in this checkout: the hook's own first stage, or every step CI
 * selects for the change (`reached`), to diagnose a failed run.
 *
 * @category programs
 */
export const preflight = Effect.fn("PrePush.preflight")(function* ({
  ref,
  remote,
  stage
}: {
  readonly ref: string
  readonly remote: string
  readonly stage: LocalStage
}): Effect.fn.Return<void, PrePushError, PrePushServices> {
  const repo = yield* Repo
  yield* Effect.scoped(
    Effect.gen(function* () {
      const head = yield* gitAt(repo.root)(["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`])
      const started = yield* Clock.currentTimeMillis
      const lease = yield* leased()
      const base = yield* prePushBase({ cwd: repo.root, remote, ref: lease.ref })
      yield* checkHead({
        root: repo.root,
        base,
        head,
        destination: ref,
        via: "Preflight",
        stage,
        lease,
        remote,
        started
      })
    }).pipe(asPush)
  )
})
