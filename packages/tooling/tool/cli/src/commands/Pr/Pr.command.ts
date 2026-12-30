/**
 * `pr open`, `pr body <n>` and `pr footer`: pull requests opened and kept with a provenance footer naming the session
 * that owns them, so a reader can tell which session to ask about one. Nothing here pushes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { PrePushLeases } from "../Ci/PrePushLeases.service.ts"
import { fencedMerge } from "../Orchestrator/MergeFence.task.ts"
import { openerClaims } from "./OpenerClaims.task.ts"
import { openPr, openRequest, outcomeLines, previewFooter, replaceBody } from "./Pr.task.ts"
import { publishDraft, readyAfterPreflight } from "./PrPublication.task.ts"
import { PrNumber } from "./Provenance.schema.ts"

const printed = (lines: ReadonlyArray<string>) =>
  Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })

const base = Flag.String("base").pipe(
  Flag.withDescription("The branch the pull request merges into"),
  Flag.withDefault("main")
)

/**
 * `pr open`.
 *
 * @category programs
 */
export const prOpenCommand = Command.make(
  "open",
  {
    title: Flag.String("title").pipe(
      Flag.withDescription("The pull request's title; needed to open one, unused when one is open"),
      Flag.optional
    ),
    bodyFile: Flag.String("body-file").pipe(
      Flag.withDescription("A Markdown file with the body; needed to open one, unused when one is open"),
      Flag.optional
    ),
    base,
    draft: Flag.Boolean("draft").pipe(Flag.withDescription("Open it as a draft"), Flag.withDefault(false)),
    agentLoop: Flag.Boolean("agent-loop").pipe(
      Flag.withDescription("Apply the agent-loop label to a new proposal opened by agents loop-proposal"),
      Flag.withDefault(false)
    ),
    sweep: Flag.Boolean("sweep").pipe(
      Flag.withDescription(
        "A sweep: labelled `sweep`, and refused while another sweep is open (docs/standards/sweeps.md)"
      ),
      Flag.withDefault(false)
    ),
    revert: Flag.Boolean("revert").pipe(
      Flag.withDescription(
        "The pull request undoes changes its base has on purpose: the check that refuses a file put back is skipped"
      ),
      Flag.withDefault(false)
    )
  },
  (args) =>
    openPr(
      openRequest({
        title: args.title,
        bodyFile: args.bodyFile,
        base: args.base,
        draft: args.draft,
        agentLoop: args.agentLoop,
        sweep: args.sweep,
        revert: args.revert
      })
    ).pipe(Effect.flatMap((outcome) => printed(outcomeLines(outcome))))
).pipe(
  Command.withShortDescription(
    "Open the branch's pull request with a provenance footer naming this session, or stamp the open one again. Never pushes"
  ),
  Command.withDescription(
    "Open the branch's pull request into `main` (`--base <branch>` for another, `--draft` for a draft, `--sweep` for a sweep, labelled `sweep` and refused while another sweep is open: `docs/standards/sweeps.md`), or stamp the open one again. It is refused when the branch holds a file as it was before a change `main` already has, which merging it would undo, naming the file and the change (`--revert` for a pull request that undoes it on purpose); otherwise it opens it with the file's body, then ends the body with the provenance footer naming the session that owns it: its T3 thread's title, its Claude or Codex session, its model. It never pushes, and refuses `main`, a `release/*` branch, and a branch whose head origin lacks, naming `git push -u origin <branch>`. On a branch whose pull request is open it changes neither the title nor the body's text and stamps the footer again, so it is run again after every push; with nothing new it writes nothing. Claude Code's Bash hook (`bun run beep hook bash`) refuses `gh pr create` and suggests this line (DECISIONS, \"pull request provenance\"); it also refuses a force push and a push to `main`, a `release/*` branch or a tag, a bare `git push` from a checkout of `main` included, and lets every other push run without asking (DECISIONS, \"the push guard\")"
  ),
  examples([
    {
      words: '--title "feat: say what changed" --body-file body.md',
      does: "Opens the branch's pull request into main with this session's provenance footer"
    },
    { does: "Stamps the branch's open pull request again, after a push" }
  ])
)

/**
 * `pr body <n>`.
 *
 * @category programs
 */
export const prBodyCommand = Command.make(
  "body",
  {
    number: Argument.Int("number").pipe(
      Argument.withSchema(PrNumber),
      Argument.withDescription("The pull request's number")
    ),
    bodyFile: Flag.String("body-file").pipe(Flag.withDescription("A Markdown file with the new body"))
  },
  (args) =>
    replaceBody({ number: args.number, bodyFile: args.bodyFile }).pipe(
      Effect.flatMap((outcome) => printed(outcomeLines(outcome)))
    )
).pipe(
  Command.withShortDescription(
    "Replace a pull request's body, keeping its provenance footer and stamping this session"
  ),
  Command.withDescription(
    "Replace pull request `<n>`'s body with the file's, keeping its provenance footer, stamped for this session, and any text a bot added after it. The Bash hook refuses `gh pr edit` with `--body`, `--body-file`, `-b` or `-F` and suggests this line; `gh pr edit` with no body flag (a title, a label) still runs"
  ),
  example({
    words: "812 --body-file body.md",
    does: "Replaces pull request 812's body with body.md, keeping its footer"
  })
)

/**
 * `pr footer`.
 *
 * @category programs
 */
export const prFooterCommand = Command.make(
  "footer",
  {
    pr: Flag.Int("pr").pipe(
      Flag.withSchema(PrNumber),
      Flag.withDescription("The pull request's number, for the footer's JSON"),
      Flag.optional
    ),
    base
  },
  (args) => previewFooter({ pr: args.pr, base: args.base }).pipe(Effect.flatMap(printed))
).pipe(
  Command.withShortDescription(
    "Print the provenance footer this session would write for the branch checked out. Writes nothing, reaches no GitHub"
  ),
  Command.withDescription(
    "Print the provenance footer this session would write for the branch checked out, with a sentence for each lookup that failed. Writes nothing, reaches no GitHub. `--pr <n>` names the pull request in its JSON, `--base <branch>` is the diff its packets are read from. `git config beep.provenance.titles off` keeps every title out of a clone's footers"
  ),
  example({ does: "Prints the footer this session would write for the branch, reaching no GitHub" })
)

/** The `pr` group. */
/**
 * `pr merge <n>`: merges through the gate, never `--auto`.
 *
 * **Details**
 *
 * decision: 2026-11-30-pull-requests-merge-through-a-check-at-merge
 *
 * @category programs
 */
export const prMergeCommand = Command.make(
  "merge",
  {
    number: Argument.Int("number").pipe(
      Argument.withSchema(PrNumber),
      Argument.withDescription("The pull request's number")
    ),
    wait: Flag.Boolean("wait").pipe(
      Flag.withDescription("While the pull request's run is still running, wait for it instead of stopping"),
      Flag.withDefault(false)
    ),
    head: Flag.String("head").pipe(
      Flag.withDescription("The head commit that was checked: refused when the pull request's head is another"),
      Flag.optional
    )
  },
  (args) => fencedMerge({ number: args.number, wait: args.wait, head: args.head }).pipe(Effect.flatMap(Console.log))
).pipe(
  Command.withShortDescription(
    "Submit a checked pull request to main's merge queue, or merge it where there is none, at its checked head, and report the result GitHub confirms"
  ),
  Command.withDescription(
    "Submit pull request `<n>` to merge into `main` through the gate (explorations/ideal-architecture/decisions/2026-11-30-pull-requests-merge-through-a-check-at-merge.md). It reads `main`'s last finished push run of CI and its last finished nightly run of everything (`schedule`, or `workflow_dispatch` when the night was asked for again; a run cancelled before a job of it began is passed over, one cancelled after a job failed, or with a job at its work, is red) and refuses while a job of either is red, unless the pull request's body names that job on a line `Mends main: <job>`: a red night is main red, and when the newest push run is green, a red job of an older one, of the last twenty and since the last green night, still counts until later push runs show it mended. A push starts only the jobs its change reaches, and may give a check fewer of its tasks, so a job that failed at its turbo work counts until each task that failed has passed, run or replayed, in a later job of the same check, whatever else is red in it, read from the turbo times the jobs keep (the `turbo-runs-*` artifacts, downloaded only when an older job is red and a later one shares a check with it); one that failed at a step beside that work, until a step of that name succeeds in such a job; and any other, a law or a job that failed before its work, until every check its name holds has passed. Where those times cannot be read, or the job was stopped at its work or at a step after it, the job stays red and the refusal says so. For that, for a check, task or step that was renamed or moved, and for one no later push reaches, a green night clears it: ask for one with `gh workflow run ci.yml --ref main`. A flake is cleared by running the red run's failed jobs again; the refusal names both ways. It reads the pull request's own run of CI on its head and refuses while any job is red, every job and not only the two the rule requires; stops while the run is still running, or with `--wait` waits for it (`gh run watch`, which can outlast a tool call's time limit: start it in the background). When that run tested the `main` there is now (named in its step \"The main this run tested, <sha>\", `bun run beep ci tested-main`), it submits the request. When the run tested an older `main`, or names none, and `main` has a merge queue (the pull request's `isMergeQueueEnabled`), it submits the request with no check here: the queue runs CI on the head merged with the current `main` before it lands (explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-merge-queue-checks-the-merge-not-the-workstation.md). Where `main` has no merge queue, it merges the head into the current `main` in a scratch worktree, `.claude/worktrees/pr-merge-<n>`, installs, runs `bun run beep check changed --stage reached --base <the main the run tested>` there at `--concurrency=2`, removes the worktree, refuses a conflict or a red task, and reads `main` again: moved, it checks again (three times at most); unmoved, it submits the request. Where `main` has a merge queue, the request is GitHub's `enqueuePullRequest` (`gh api graphql`) with the head as `expectedHeadOid`, and the queue's own settings decide how it lands; it first reads where the pull request stands (`mergeQueueEntry`), says its place when it is in the queue already and asks nothing, refuses naming both heads when it was pushed since, and otherwise prints its place in the queue, or GitHub's words when GitHub refuses it (read again after a refusal, a push or a queueing since is said as such). Where `main` has none, the request is `gh pr merge <n> --merge --match-head-commit <head>`, never `--auto`, and it prints the confirmed merge commit or says the pull request is still open. Before any of it, only the session that owns the pull request (its provenance footer names it among the sessions that opened or pushed it) or the session that holds the current generation of the orchestrator role (`bun run beep orchestrator who`) goes on; any other session is refused, naming the pull request's owners and the role's holder, and so is one that owns nothing when the role's record cannot be read. A pull request opened with `gh` has no footer and so no owner: the session that opened or pushed it runs `bun run beep pr open` on its branch, which stamps it into the footer, and merges again. A draft, a closed pull request and one into another branch are refused first, and with `--head <sha>` so is one whose head is no longer the commit that was checked. The Bash hook refuses `gh pr merge` (all but `--disable-auto`) and suggests this line"
  ),
  example({
    words: '812 --wait --head "$(git rev-parse HEAD)"',
    does: "Waits for pull request 812's run, then submits it through the gate if its head is still this checkout's"
  })
)

const prDraftCommand = Command.make(
  "publish-draft",
  {
    title: Flag.String("title").pipe(Flag.withDescription("The title for a new draft")),
    bodyFile: Flag.String("body-file").pipe(Flag.withDescription("The Markdown body to publish with the evidence")),
    repair: Flag.String("repair").pipe(Flag.withDescription("The shared repair's GitHub issue or PR URL"))
  },
  (args) => publishDraft(args).pipe(Effect.flatMap((outcome) => printed(outcomeLines(outcome))))
).pipe(
  Command.withShortDescription("Push this branch for draft publication with evidence for any shared main failure"),
  Command.withDescription(
    "Checks the exact head and a fresh main. A failing check can pass for draft publication only if the same failure reproduces on untouched main. Attaches the evidence and repair link to the draft."
  ),
  example({
    words:
      '--title "feat: inventory" --body-file body.md --repair https://github.com/beep-effect/inventory-import/pull/996',
    does: "Pushes and opens or updates a draft with the shared repair and the check's evidence"
  })
)

const prReadyCommand = Command.make(
  "ready",
  {
    number: Argument.Int("number").pipe(
      Argument.withSchema(PrNumber),
      Argument.withDescription("The open draft pull request number")
    )
  },
  ({ number }) => readyAfterPreflight(number).pipe(Effect.flatMap(Console.log))
).pipe(
  Command.provide(PrePushLeases.layer.pipe(Layer.provide(ProcessTable.layer))),
  Command.withShortDescription("Mark a draft ready after a green preflight of its head and freshly fetched main"),
  Command.withDescription(
    "Checks the draft's exact head merged with freshly fetched main. After a green result, verifies the draft still has that head and marks it ready."
  ),
  example({ words: "812", does: "Checks the draft's head and marks it ready only if preflight passes" })
)

const openerClaimsCommand = Command.make(
  "opener-claims",
  {
    repository: Argument.String("repository").pipe(Argument.withDescription("An enrolled GitHub owner/name")),
    enrollment: Flag.String("enrollment").pipe(Flag.withDescription("The local enrollment file"))
  },
  (input) => openerClaims(input).pipe(Effect.flatMap(Console.log))
).pipe(
  Command.withDescription(
    "Read the merged pull request head references and opener claims used by the local agents links command."
  ),
  example({
    words: "octocat/example --enrollment ./record/enrollment.json",
    does: "Reads the enrolled repository's pull request evidence"
  })
)

/**
 * The pull request commands.
 *
 * @category programs
 */
export const prCommand = Command.make("pr").pipe(
  Command.withDescription("Pull requests with a provenance footer naming the session that owns them"),
  example({ words: "--help", does: "Lists the pull request commands" }),
  Command.withSubcommands(
    A.make(
      prOpenCommand,
      prBodyCommand,
      prFooterCommand,
      prDraftCommand,
      prReadyCommand,
      prMergeCommand,
      openerClaimsCommand
    )
  )
)
