/**
 * Publish a checked loop proposal through the repository's feature push and pull request commands.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { LoopProposal } from "@beep/agent-record-model/LoopProposal"
import { loopBody, loopLabel, openRefusal, ChangeKind } from "@beep/agent-record-model/LoopProposal"
import type { ReplayCandidate } from "@beep/agent-record-model/ReplayCandidate"
import { withStatics } from "@beep/schema/SchemaUtils"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { carriesLoopEvidence } from "./LoopProposal.task.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import { $I } from "./internal/identity.ts"

const repository = "beep-effect/inventory-import"
const branchPrefix = "agent-loop/proposal-"
const stopped = (reason: string) => TransferStopped.make({ reason })

type PublicationError = TransferStopped | PlatformError.PlatformError
type PublicationServices = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner

class PullLabel extends S.Opaque<PullLabel, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String.pipe(S.annotateKey({ description: "The GitHub label name" })) }).pipe(
    $I.annotate("PullLabel", { description: "A label GitHub reports on a pull request" })
  )
) {}

class ListedPull extends S.Opaque<ListedPull, { readonly brand: unique symbol }>()(
  S.Struct({
    headRefName: S.String.pipe(S.annotateKey({ description: "The pull request's head branch" })),
    labels: S.Array(PullLabel).pipe(S.annotateKey({ description: "The pull request's labels" })),
    url: S.String.pipe(S.annotateKey({ description: "The pull request's GitHub address" }))
  }).pipe($I.annotate("ListedPull", { description: "A GitHub pull request as read by the publication gate" }))
) {}

const Pulls = ListedPull.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

const readPulls = (input: { readonly cwd: string; readonly filters: ReadonlyArray<string> }) =>
  runOutcomeReader({
    cwd: input.cwd,
    program: "gh",
    args: ["pr", "list", "--repo", repository, "--limit", "1000", "--json", "headRefName,labels,url", ...input.filters]
  }).pipe(
    Effect.flatMap(Pulls.decodeEffect),
    Effect.mapError(() => stopped("Could not read the open or previous loop pull requests from GitHub."))
  )

/**
 * Read the one-open gate, including a reserved proposal branch whose label may not have been attached yet.
 *
 * @category programs
 */
export const loopOpenRefusal = (input: { readonly cwd: string; readonly target?: string }) =>
  (input.target ?? repository) !== repository
    ? Effect.fail(stopped("The repository's publication command only publishes to Inventory Import."))
    : readPulls({ cwd: input.cwd, filters: ["--state", "open"] }).pipe(
        Effect.flatMap((pulls) =>
          pulls.length >= 1000
            ? Effect.fail(stopped("GitHub's open pull request list reached its limit. The loop opens none."))
            : Effect.succeed(
                openRefusal(
                  A.countBy(
                    pulls,
                    (pull) =>
                      Str.startsWith(branchPrefix)(pull.headRefName) ||
                      A.some(pull.labels, (label) => label.name === loopLabel)
                  )
                )
              )
        )
      )

const changePaths = {
  Skill: /^\.agents\/skills\/[^/]+\//,
  Rule: /^(?:\.agents\/traits\/|docs\/standards\/|AGENTS\.md$|CLAUDE\.md$)/,
  Hook: /^(?:lefthook\.yml$|\.claude\/hooks\/|packages\/tooling\/tool\/cli\/src\/commands\/(?:Hook\/|[^/]+\/[^/]*Hook\.))/,
  Doc: /\.md$/
}

const publishCommand = Effect.fn("loop.publishCommand")(function* (input: {
  readonly cwd: string
  readonly args: ReadonlyArray<string>
  readonly failure: string
}): Effect.fn.Return<string, PublicationError, Scope.Scope | ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(
    ChildProcess.make("beep-cli", input.args, {
      cwd: input.cwd,
      stdin: "ignore",
      stderr: "ignore",
      extendEnv: true,
      env: { AGENT_LOOP: undefined, GH_REPO: repository }
    })
  )
  const stdout = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
  if ((yield* child.exitCode) !== 0) return yield* stopped(input.failure)
  return stdout
}, Effect.scoped)

const readPreparedChange = Effect.fn("loop.readPreparedChange")(function* (input: {
  readonly cwd: string
  readonly head: string
  readonly file: string
}): Effect.fn.Return<ReadonlyArray<string>, PublicationError, ChildProcessSpawner.ChildProcessSpawner> {
  const { cwd, head, file } = input
  const git = (args: ReadonlyArray<string>) => runOutcomeReader({ cwd, program: "git", args })
  const main = yield* git(["ls-remote", "--exit-code", `https://github.com/${repository}.git`, "refs/heads/main"])
  const parents = yield* git(["show", "-s", "--format=%P", head])
  if (main !== `${parents}\trefs/heads/main`)
    return yield* stopped("Prepare exactly one commit on the current GitHub main before publishing.")
  const changed = yield* git(["diff-tree", "--no-commit-id", "--raw", "-r", parents, head])
  const change = /^:(?:000000|100644|100755) (?:100644|100755) [a-f0-9]+ [a-f0-9]+ (?:A|M)\t(.+)$/.exec(changed)
  if (change?.[1] !== file)
    return yield* stopped("The prepared commit must add or edit only the declared regular file.")
  const size = yield* git(["diff", "--no-textconv", "--numstat", parents, head, "--", file])
  if (!/^\d+\t\d+\t/.test(size)) return yield* stopped("The prepared file must be text.")

  const message = yield* git(["show", "-s", "--format=%B", head])
  const diff = yield* git([
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--unified=0",
    parents,
    head,
    "--",
    file
  ])
  const additions = A.filter(Str.split(diff, "\n"), (line) => Str.startsWith("+")(line))
  return [message, ...additions]
})

const publishCheckedChange = Effect.fn("loop.publishCheckedChange")(function* (input: {
  readonly cwd: string
  readonly branch: string
  readonly proposal: LoopProposal
  readonly candidates: ReadonlyArray<ReplayCandidate>
  readonly additions: ReadonlyArray<string>
}): Effect.fn.Return<string, PublicationError, Scope.Scope | PublicationServices> {
  const { cwd, branch, proposal, candidates, additions } = input
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const title = `chore: update ${ChangeKind.changeWords(proposal.kind)} from loop evidence`
  const body = loopBody(proposal)
  if (carriesLoopEvidence(A.join([title, body, ...additions], "\n"), candidates))
    return yield* stopped("The proposed publication contains private session material. This run opens none.")

  yield* runOutcomeReader({
    cwd,
    program: "gh",
    args: ["api", `repos/${repository}/labels/${loopLabel}`, "--silent"]
  }).pipe(Effect.mapError(() => stopped("The agent-loop label could not be verified. This run opens none.")))

  const temporary = yield* fs.makeTempDirectoryScoped({ prefix: "agent-loop-" })
  const bodyFile = path.join(temporary, "body.md")
  yield* fs.writeFileString(bodyFile, body, { mode: 0o600 })
  yield* publishCommand({
    cwd,
    args: ["push"],
    failure: "The feature push was not verified. Inspect the proposal ref before retrying."
  })
  const occupied = yield* loopOpenRefusal({ cwd })
  if (O.isSome(occupied)) return occupied.value
  yield* publishCommand({
    cwd,
    args: ["pr", "open", "--agent-loop", "--title", title, "--body-file", bodyFile],
    failure: "The publication command did not confirm the pull request. Inspect the proposal branch before retrying."
  })
  const confirmed = yield* readPulls({ cwd, filters: ["--state", "open", "--head", branch, "--label", loopLabel] })
  const opened = A.findFirst(confirmed, (pull) => pull.headRefName === branch)
  if (O.isNone(opened))
    return yield* stopped("GitHub did not confirm an open, labelled pull request for the proposal branch.")
  return `Opened the labelled loop pull request ${opened.value.url}.`
}, Effect.scoped)

/**
 * Serialize publication on the rebuild machine and validate the commit before any push. A reserved branch is
 * immutable by construction: its name includes the checked commit. A prior pull request for that branch ends the run.
 *
 * @category programs
 */
export const publishLoopProposal = Effect.fn("loop.publishProposal")(function* (input: {
  readonly cwd: string
  readonly proposal: LoopProposal
  readonly candidates: ReadonlyArray<ReplayCandidate>
}): Effect.fn.Return<string, Config.ConfigError | PublicationError, PublicationServices> {
  const { cwd, proposal, candidates } = input
  if (proposal.repository !== repository)
    return yield* stopped("The repository's publication command only publishes to Inventory Import.")
  if (!changePaths[proposal.kind].test(proposal.path))
    return yield* stopped("The prepared path does not match the declared kind of change.")

  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const home = yield* Config.String("HOME")
  const directory = path.join(home, ".local", "share", "agent-record")
  const lock = path.join(directory, "loop-publication.lock")
  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
  return yield* Effect.acquireUseRelease(
    fs
      .makeDirectory(lock, { mode: 0o700 })
      .pipe(Effect.mapError(() => stopped("The loop publication lock could not be acquired. This run opens none."))),
    Effect.fnUntraced(function* (): Effect.fn.Return<string, PublicationError, PublicationServices> {
      const occupied = yield* loopOpenRefusal({ cwd })
      if (O.isSome(occupied)) return occupied.value

      const git = (args: ReadonlyArray<string>) => runOutcomeReader({ cwd, program: "git", args })
      const head = yield* git(["rev-parse", "--verify", "HEAD"])
      const branch = yield* git(["symbolic-ref", "--short", "HEAD"])
      if (branch !== `${branchPrefix}${head}`)
        return yield* stopped("Check out the prepared commit on agent-loop/proposal-<full HEAD>.")
      const previous = yield* readPulls({ cwd, filters: ["--state", "all", "--head", branch] })
      if (A.isReadonlyArrayNonEmpty(previous)) return "This commit already has a pull request. This run opens none."

      const additions = yield* readPreparedChange({ cwd, head, file: proposal.path })
      return yield* publishCheckedChange({ cwd, branch, proposal, candidates, additions })
    }),
    () => fs.remove(lock).pipe(Effect.ignore({ log: "Warn", message: "Could not release the loop publication lock." }))
  )
})
