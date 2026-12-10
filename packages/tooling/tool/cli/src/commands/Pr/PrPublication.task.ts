/**
 * Explicit draft publication and the green check required before promoting a draft against main.
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { HostBudget } from "../Check/HostBudget.service.ts"
import { preflight } from "../Ci/PrePush.task.ts"
import type { PrePushLeases } from "../Ci/PrePushLeases.service.ts"
import { GitHub } from "./GitHub.service.ts"
import { MergeGitHub } from "./MergeGitHub.service.ts"
import type { PrOutcome } from "./Pr.task.ts"
import { openPr, openRequest, replaceBody } from "./Pr.task.ts"
import type { MergeTarget } from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"
import type { SessionSources } from "./SessionSources.service.ts"

const report = Effect.fn("Pr.publicationReport")(function* ({
  command,
  args
}: {
  readonly command: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(command, args)
  if (answer.code !== 0)
    return yield* RepoError.make({ path: command, message: Str.trim(answer.stderr || answer.stdout) })
  return Str.trim(answer.stdout)
})

const requireDraft = Effect.fn("Pr.requireDraft")(function* (
  number: PrNumber
): Effect.fn.Return<MergeTarget, RepoError, MergeGitHub> {
  const github = yield* MergeGitHub
  const pull = yield* github.target(number)
  if (!pull.open || !pull.draft || pull.base !== "main")
    return yield* RepoError.make({
      path: `#${number}`,
      message: "This command requires an open draft targeting main."
    })
  return pull
})

/** Branches that cannot be published as feature drafts. */
const reservedBranch = (branch: string): boolean =>
  branch === "main" || branch === "reference" || Str.startsWith("release/")(branch)

/** Checks the push result and requires its publication hook receipt. */
const verifyPushReceipt = Effect.fn("Pr.verifyPushReceipt")(function* ({
  pushed,
  receipt,
  destination
}: {
  readonly pushed: { readonly stdout: string; readonly stderr: string; readonly code: number }
  readonly receipt: string
  readonly destination: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  if (Str.isNonEmpty(pushed.stdout)) yield* Console.log(pushed.stdout)
  if (Str.isNonEmpty(pushed.stderr)) yield* Console.error(pushed.stderr)
  if (pushed.code !== 0)
    return yield* RepoError.make({ path: destination, message: `Draft push exited ${pushed.code}.` })
  if (!(yield* repo.exists(receipt)))
    return yield* RepoError.make({
      path: destination,
      message: "No hook receipt was produced. No pull request was created or updated."
    })
})

/**
 * Pushes exactly this branch and uses the hook's matching-base evidence to open or update a draft.
 *
 * @category programs
 */
export const publishDraft = Effect.fn("Pr.publishDraft")(function* (request: {
  readonly repair: string
  readonly title: string
  readonly bodyFile: string
}): Effect.fn.Return<
  PrOutcome,
  RepoError | PlatformError.PlatformError,
  Repo | GitHub | MergeGitHub | FileSystem.FileSystem | SessionSources
> {
  const repo = yield* Repo
  const github = yield* GitHub
  const fs = yield* FileSystem.FileSystem
  const repair = Str.match(/^https:\/\/github\.com\/beep-effect\/inventory-import\/(issues|pull)\/([1-9][0-9]*)$/)(
    request.repair
  )
  if (O.isNone(repair))
    return yield* RepoError.make({
      path: "shared repair",
      message: "Link a repair issue or PR in beep-effect/inventory-import."
    })
  const [, kind, number] = repair.value
  yield* report({
    command: "gh",
    args: [
      "api",
      `repos/beep-effect/inventory-import/${kind === "pull" ? "pulls" : "issues"}/${number}`,
      "--jq",
      ".html_url"
    ]
  })
  const branch = yield* report({ command: "git", args: ["symbolic-ref", "--short", "HEAD"] })
  if (reservedBranch(branch))
    return yield* RepoError.make({ path: branch, message: "Draft publication requires a feature branch." })
  const existing = yield* github.openFor(branch)
  if (O.isSome(existing)) yield* requireDraft(existing.value.number)
  const head = yield* report({ command: "git", args: ["rev-parse", "--verify", "HEAD"] })
  const hook = yield* report({ command: "git", args: ["hook", "list", "pre-push"] })
  if (!Str.isNonEmpty(hook))
    return yield* RepoError.make({ path: "pre-push", message: "Install the publication hook with bun install first." })
  const body = yield* repo.text(repo.resolve(request.bodyFile))
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "beep-draft-" })
      const receipt = repo.join(directory, "receipt.md")
      const destination = `refs/heads/${branch}`
      const pushed = yield* repo.run("git", ["push", "origin", `${head}:${destination}`], {
        env: {
          BEEP_DRAFT_REPAIR: request.repair,
          BEEP_DRAFT_REF: destination,
          BEEP_DRAFT_RECEIPT: receipt,
          LEFTHOOK: "1"
        }
      })
      yield* verifyPushReceipt({ pushed, receipt, destination })
      const current = yield* report({ command: "git", args: ["rev-parse", "--verify", "HEAD"] })
      if (current !== head)
        return yield* RepoError.make({
          path: destination,
          message: "The local head changed during publication. No pull request was created or updated."
        })
      const bodyFile = repo.join(directory, "body.md")
      const evidence = yield* repo.text(receipt)
      yield* repo.write(bodyFile, `${Str.trimEnd(body)}\n\n${evidence}\n`)
      const now = yield* github.openFor(branch)
      if (O.isSome(now)) {
        const draft = yield* requireDraft(now.value.number)
        if (draft.head !== head)
          return yield* RepoError.make({
            path: destination,
            message: "The draft head changed before the evidence was attached."
          })
        return yield* replaceBody({ number: draft.number, bodyFile })
      }
      return yield* openPr(
        openRequest({
          title: O.some(request.title),
          bodyFile: O.some(bodyFile),
          base: "main",
          draft: true,
          sweep: false,
          revert: false
        })
      )
    })
  )
})

/**
 * Marks a draft ready only after checking its head merged with freshly fetched main.
 *
 * @category programs
 */
export const readyAfterPreflight = Effect.fn("Pr.readyAfterPreflight")(function* (
  number: PrNumber
): Effect.fn.Return<
  string,
  RepoError | Config.ConfigError | PlatformError.PlatformError,
  | Repo
  | MergeGitHub
  | Path.Path
  | FileSystem.FileSystem
  | ChildProcessSpawner.ChildProcessSpawner
  | HostBudget
  | PrePushLeases
> {
  const draft = yield* requireDraft(number)
  yield* report({
    command: "git",
    args: ["fetch", "--no-tags", "--no-write-fetch-head", "origin", `refs/pull/${number}/head`]
  })
  yield* preflight({ ref: draft.head, remote: "origin", stage: "reached" })
  const current = yield* requireDraft(number)
  if (current.head !== draft.head)
    return yield* RepoError.make({
      path: `#${number}`,
      message: "The draft head changed during preflight. Check it again."
    })
  return yield* report({ command: "gh", args: ["pr", "ready", String(number)] })
})
