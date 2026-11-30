/**
 * `pr open`, `pr body <n>` and `pr footer`: pull requests opened and kept with a provenance footer naming the session
 * that owns them (DECISIONS, 2026-11-29, "pull request provenance"). Nothing here pushes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { openPr, openRequest, outcomeLines, previewFooter, replaceBody } from "./Pr.task.ts"

const printed = (lines: ReadonlyArray<string>) =>
  Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })

const base = Flag.String("base").pipe(
  Flag.withDescription("The branch the pull request merges into"),
  Flag.withDefault("main")
)

/** `pr open`. */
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
        sweep: args.sweep,
        revert: args.revert
      })
    ).pipe(Effect.flatMap((outcome) => printed(outcomeLines(outcome))))
).pipe(
  Command.withDescription(
    "Open the branch's pull request with a provenance footer naming this session, or stamp the open one again. Never pushes"
  )
)

/** `pr body <n>`. */
export const prBodyCommand = Command.make(
  "body",
  {
    number: Argument.Int("number").pipe(Argument.withDescription("The pull request's number")),
    bodyFile: Flag.String("body-file").pipe(Flag.withDescription("A Markdown file with the new body"))
  },
  (args) =>
    replaceBody({ number: args.number, bodyFile: args.bodyFile }).pipe(
      Effect.flatMap((outcome) => printed(outcomeLines(outcome)))
    )
).pipe(
  Command.withDescription("Replace a pull request's body, keeping its provenance footer and stamping this session")
)

/** `pr footer`. */
export const prFooterCommand = Command.make(
  "footer",
  {
    pr: Flag.Int("pr").pipe(Flag.withDescription("The pull request's number, for the footer's JSON"), Flag.optional),
    base
  },
  (args) => previewFooter({ pr: args.pr, base: args.base }).pipe(Effect.flatMap(printed))
).pipe(
  Command.withDescription(
    "Print the provenance footer this session would write for the branch checked out. Writes nothing, reaches no GitHub"
  )
)

/** The `pr` group. */
export const prCommand = Command.make("pr").pipe(
  Command.withDescription("Pull requests with a provenance footer naming the session that owns them"),
  Command.withSubcommands(A.make(prOpenCommand, prBodyCommand, prFooterCommand))
)
