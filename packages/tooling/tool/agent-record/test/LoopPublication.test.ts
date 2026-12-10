/**
 * The loop publishes only a commit prepared as exactly one text change on current main, read through git, and confirms
 * the pull request it opens. git, gh and beep-cli are scripted here: no process runs and GitHub is not reached.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LoopProposal } from "@beep/agent-record-model/LoopProposal"
import { TransferStopped } from "@beep/agent-record/AgentRecordTool"

import { publishLoopProposal } from "../src/LoopPublication.task.ts"
import { printed, scriptedSpawner } from "./support/Processes.fixture.ts"

const head = Str.repeat("a", 40)
const parent = Str.repeat("b", 40)
const branch = `agent-loop/proposal-${head}`
const file = "docs/example.md"
const opened = "https://github.com/beep-effect/inventory-import/pull/1"
const confirmed = `[{"headRefName":"${branch}","labels":[{"name":"agent-loop"}],"url":"${opened}"}]`

/** How the prepared commit reads through git: main's tip, the raw change, its line counts and its added lines. */
const prepared = {
  main: `${parent}\trefs/heads/main`,
  raw: `:100644 100644 ${Str.repeat("c", 40)} ${Str.repeat("d", 40)} M\t${file}`,
  numstat: `3\t0\t${file}`,
  added: "+Check the validation before each change reaches main."
}

/** git, gh and beep-cli as the publication reads them, with the prepared commit as given. */
const script =
  (commit: typeof prepared) => (command: { readonly program: string; readonly args: ReadonlyArray<string> }) => {
    const words = A.join(command.args, " ")
    if (command.program === "beep-cli") return printed("")
    if (command.program === "gh" && Str.startsWith("api ")(words)) return printed("")
    if (command.program === "gh") return printed(Str.includes("--label")(words) ? confirmed : "[]")
    if (command.program !== "git") return O.none()
    if (words === "rev-parse --verify HEAD") return printed(head)
    if (words === "symbolic-ref --short HEAD") return printed(branch)
    if (Str.startsWith("ls-remote ")(words)) return printed(commit.main)
    if (words === `show -s --format=%P ${head}`) return printed(parent)
    if (Str.startsWith("diff-tree ")(words)) return printed(commit.raw)
    if (Str.startsWith("diff --no-textconv --numstat ")(words)) return printed(commit.numstat)
    if (words === `show -s --format=%B ${head}`) return printed("docs: name the missed validation")
    if (Str.startsWith("diff --no-ext-diff ")(words)) return printed(commit.added)
    return O.none()
  }

/** Publish the fixture's proposal from a fresh home folder, with git, gh and beep-cli answering as `commit` reads. */
const publish = Effect.fnUntraced(function* (
  commit: typeof prepared
): Effect.fn.Return<
  string,
  S.SchemaError | Config.ConfigError | TransferStopped | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const home = yield* fs.makeTempDirectoryScoped()
  const proposal = yield* LoopProposal.decodeEffect({
    repository: "beep-effect/inventory-import",
    kind: "Doc",
    path: file,
    pattern: "The same validation was missed before each change reached main.",
    reworked: 1,
    reverted: 4,
    notJudged: 0,
    spanDays: 14,
    expects: "ReworkRate",
    settleBy: "2031-02-20"
  })
  return yield* publishLoopProposal({ cwd: home, proposal, candidates: [] }).pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(script(commit))),
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: home }))
  )
})

type Fails = S.SchemaError | Config.ConfigError | TransferStopped | PlatformError.PlatformError
type Needs = FileSystem.FileSystem | Path.Path | Scope.Scope

layer(NodeServices.layer)("the loop's publication gate", (it) => {
  it.effect(
    "publishes one text change prepared on current main and confirms its labelled pull request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const result = yield* Effect.result(publish(prepared))
      assertSuccess(result, `Opened the labelled loop pull request ${opened}.`)
    })
  )

  it.effect(
    "refuses a commit that is not one commit on GitHub's current main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const result = yield* Effect.result(publish({ ...prepared, main: `${Str.repeat("e", 40)}\trefs/heads/main` }))
      assertFailure(
        result,
        TransferStopped.make({ reason: "Prepare exactly one commit on the current GitHub main before publishing." })
      )
    })
  )

  it.effect(
    "refuses a commit that changes a file other than the declared one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const raw = `:100644 100644 ${Str.repeat("c", 40)} ${Str.repeat("d", 40)} M\tdocs/other.md`
      const result = yield* Effect.result(publish({ ...prepared, raw }))
      assertFailure(
        result,
        TransferStopped.make({ reason: "The prepared commit must add or edit only the declared regular file." })
      )
    })
  )

  it.effect(
    "refuses a declared file that git counts as binary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const result = yield* Effect.result(publish({ ...prepared, numstat: `-\t-\t${file}` }))
      assertFailure(result, TransferStopped.make({ reason: "The prepared file must be text." }))
    })
  )

  it.effect(
    "reads the commit's added lines and refuses one that carries a redaction placeholder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const result = yield* Effect.result(publish({ ...prepared, added: "+The key was [REDACTED:key]." }))
      assertFailure(
        result,
        TransferStopped.make({
          reason: "The proposed publication contains private session material. This run opens none."
        })
      )
    })
  )
})
