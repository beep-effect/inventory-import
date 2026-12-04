/**
 * Checks the proposed GitHub merge of the pushed commit and a newly fetched main. A scratch clone shares Git
 * objects with the source but owns the index, configuration, dependencies, and cache used by the checks.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { PrePushStep } from "./PrePushPlan.task.ts"
import { prePushPlan, runPrePushStep, verifyPrePushWorkflows } from "./PrePushPlan.task.ts"
import type { PrePushProcessResult } from "./PrePushProcess.task.ts"
import { mustPrePushProcess, prePushProcess } from "./PrePushProcess.task.ts"

type PrePushError = RepoError | Config.ConfigError | PlatformError.PlatformError
type Process = ChildProcessSpawner.ChildProcessSpawner
type CheckoutServices = Process | FileSystem.FileSystem
type PrePushServices = CheckoutServices | Path.Path | Repo

interface PushRow {
  readonly head: string
  readonly destination: string
}

const objectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const zero = /^0+$/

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
        !objectId.test(head) ||
        !objectId.test(previous) ||
        !Str.startsWith("refs/")(destination)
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

const cleanupRef = ({ cwd, ref }: { readonly cwd: string; readonly ref: string }) =>
  gitAt(cwd)(["update-ref", "-d", ref]).pipe(
    Effect.catch((error) =>
      Console.error(`Publication cleanup: ${error.message}. Remove ${ref} with git update-ref -d.`)
    )
  )

const prePushBase = Effect.fn("PrePush.fetchMain")(function* ({
  cwd,
  remote
}: {
  readonly cwd: string
  readonly remote: string
}): Effect.fn.Return<string, PrePushError, CheckoutServices | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const scratch = yield* fs.makeTempDirectoryScoped({ prefix: "beep-base-" })
  const ref = yield* Effect.acquireRelease(Effect.succeed(`refs/beep/pre-push/${path.basename(scratch)}`), (ref) =>
    cleanupRef({ cwd, ref })
  )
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

const installCheckout = Effect.fn("PrePush.install")(function* (
  cwd: string
): Effect.fn.Return<void, PrePushError, CheckoutServices> {
  const fs = yield* FileSystem.FileSystem
  const bunVersion = yield* fs.readFileString(`${cwd}/.bun-version`)
  const bun = Str.trim(bunVersion)
  const toolVersions = yield* fs.readFileString(`${cwd}/.tool-versions`)
  const node = A.findFirst(Str.split("\n")(toolVersions), Str.startsWith("node "))
  if (O.isNone(node))
    return yield* RepoError.make({ path: ".tool-versions", message: "The prospective tree has no Node pin." })
  yield* checkTool({ cwd, command: "bun", expected: bun })
  yield* checkTool({ cwd, command: "node", expected: `v${Str.trim(Str.slice(5)(node.value))}` })
  yield* Console.log(`TOOLS Bun ${bun}, ${node.value}; temporary cache (local to this check)`)
  yield* mustPrePushProcess({ cwd, command: "bun", args: ["install", "--frozen-lockfile"], live: true })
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

const checkDraftSteps = Effect.fn("PrePush.draftSteps")(function* (input: {
  readonly cwd: string
  readonly base: string
  readonly steps: ReadonlyArray<PrePushStep>
  readonly draft: DraftEvidence
}): Effect.fn.Return<ReadonlyArray<string>, PrePushError, Repo | CheckoutServices | Scope.Scope> {
  const { cwd, base, steps, draft } = input
  const attempted = yield* Effect.forEach(
    steps,
    (step) => runPrePushStep({ cwd, step, capture: true }).pipe(Effect.map((result) => ({ step, result }))),
    { concurrency: 1 }
  )
  const failures = A.filter(attempted, ({ result }) => result.code !== 0)
  if (!A.isReadonlyArrayNonEmpty(failures)) return ["The prospective merge passed the local checks."]
  const fs = yield* FileSystem.FileSystem
  const baseline = yield* fs.makeTempDirectoryScoped({ prefix: "beep-baseline-" })
  yield* gitAt(cwd)(["clone", "--quiet", "--shared", "--no-checkout", "--no-tags", "--", cwd, baseline])
  yield* gitAt(baseline)(["update-ref", "refs/remotes/origin/main", base])
  yield* gitAt(baseline)(["checkout", "--quiet", "--detach", base])
  yield* verifyPrePushWorkflows(baseline)
  yield* installCheckout(baseline)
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
      const control = yield* runPrePushStep({ cwd: baseline, step, capture: true })
      const mergedDiagnostic = diagnostic({ cwd, output: result.stderr })
      const baseDiagnostic = diagnostic({ cwd: baseline, output: control.stderr })
      if (
        result.code !== 1 ||
        control.code !== result.code ||
        !Str.isNonEmpty(mergedDiagnostic) ||
        baseDiagnostic !== mergedDiagnostic
      )
        return yield* RepoError.make({
          path: step.name,
          message: `Draft refused: ${step.name} did not reproduce the same exit and diagnostic on untouched main ${base}.`
        })
      return `- ${step.name} exited ${result.code} on both the prospective merge and untouched main. Each reported:

${A.join(
  A.map(Str.split("\n")(baseDiagnostic), (line) => `    ${line}`),
  "\n"
)}`
    }),
    { concurrency: 1 }
  )
})

const checkGreenSteps = Effect.fn("PrePush.greenSteps")(function* ({
  cwd,
  steps
}: {
  readonly cwd: string
  readonly steps: ReadonlyArray<PrePushStep>
}): Effect.fn.Return<void, PrePushError, CheckoutServices> {
  yield* Effect.forEach(
    steps,
    Effect.fnUntraced(function* (step: PrePushStep): Effect.fn.Return<void, PrePushError, CheckoutServices> {
      const answer = yield* runPrePushStep({ cwd, step })
      if (answer.code !== 0)
        return yield* RepoError.make({ path: step.name, message: `${step.name} exited ${answer.code}` })
    }),
    { concurrency: 1, discard: true }
  )
})

const checkHead = Effect.fn("PrePush.head")(function* ({
  root,
  base,
  head,
  destination,
  draft = O.none()
}: {
  readonly root: string
  readonly base: string
  readonly head: string
  readonly destination: string
  readonly draft?: O.Option<DraftEvidence>
}): Effect.fn.Return<void, PrePushError, Repo | CheckoutServices | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const cwd = yield* fs.makeTempDirectoryScoped({ prefix: "beep-pre-push-" })
  yield* gitAt(root)(["clone", "--quiet", "--shared", "--no-checkout", "--no-tags", "--", root, cwd])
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
  yield* verifyPrePushWorkflows(cwd)
  yield* installCheckout(cwd)
  const steps = yield* prePushPlan({ cwd, base })
  if (O.isSome(draft)) {
    const receipts = yield* checkDraftSteps({ cwd, base, steps, draft: draft.value })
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
  yield* checkGreenSteps({ cwd, steps })
  yield* Console.log(`PASS preflight ${destination}: head=${head} base=${base} tree=${tree}`)
})

/**
 * Runs the prospective merge checks for the exact commits in Git's stdin. One fetch pins main for the whole push.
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
  const heads = A.filter(rows, ({ head, destination }) => !zero.test(head) && isFeatureBranch(destination))
  const draft = yield* draftRequest
  if (O.isSome(draft) && (heads.length !== 1 || heads[0]?.destination !== draft.value.destination))
    return yield* RepoError.make({
      path: "pre-push",
      message: "A draft request must update exactly its named feature branch."
    })
  if (!A.isReadonlyArrayNonEmpty(heads)) return
  yield* Effect.scoped(
    Effect.gen(function* () {
      const base = yield* prePushBase({ cwd: repo.root, remote })
      const unique = A.dedupeWith(heads, (first, second) => first.head === second.head)
      yield* Effect.forEach(
        unique,
        ({ head, destination }) => Effect.scoped(checkHead({ root: repo.root, base, head, destination, draft })),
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
    })
  )
})

/**
 * Runs the same check explicitly for a commit resolved in this checkout.
 *
 * @category programs
 */
export const preflight = Effect.fn("PrePush.preflight")(function* ({
  ref,
  remote
}: {
  readonly ref: string
  readonly remote: string
}): Effect.fn.Return<void, PrePushError, PrePushServices> {
  const repo = yield* Repo
  yield* Effect.scoped(
    Effect.gen(function* () {
      const head = yield* gitAt(repo.root)(["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`])
      const base = yield* prePushBase({ cwd: repo.root, remote })
      yield* checkHead({ root: repo.root, base, head, destination: ref })
    })
  )
})
