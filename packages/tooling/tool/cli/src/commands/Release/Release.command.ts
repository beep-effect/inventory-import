/**
 * `release cut <major|minor|patch>` cuts a release and tags it, and never pushes; `release verify-head <branch>
 * <commit>` is the production deploy's guard, and `release verify <tag>` asks the same of one tag by hand
 * (`docs/releasing.md`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"
import { emit } from "../../Report.schema.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import {
  ReleaseCheck,
  deployable,
  release,
  releaseSentence,
  tagSentence,
  verifyHead,
  verifyTag
} from "./Release.task.ts"

const kind = Argument.ChoiceWithValue("kind", [
  ["major", "major"],
  ["minor", "minor"],
  ["patch", "patch"]
] as const).pipe(
  Argument.withDescription(
    "major or minor: cut release/<major>.<minor> from main; patch: tag the next patch on the release branch you are on"
  )
)

/** `release cut <kind>`, which `bun run release <kind>` runs. */
export const releaseCutCommand = Command.make("cut", { kind }, (args) =>
  Effect.flatMap(release(args.kind), emit(releaseSentence))
).pipe(
  Command.provide(ReleaseCheck.layer),
  Command.withDescription(
    "Cut a release: bump the app's version, write the notes, run check:full, commit and tag. Nothing is pushed"
  ),
  example({
    words: "minor",
    does: "Cuts release/<major>.<minor> from main: bumps the version, writes the notes, checks, commits and tags; pushes nothing"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run release <major|minor|patch>`",
      does: "Benjamin asks for it. Cuts a release: `major` or `minor` makes `release/<major>.<minor>` from `main`, `patch` tags the next patch on the release branch it is run on; it sets the app's version, writes the notes, runs `check:full`, commits and makes an annotated tag. It pushes nothing and prints the one push that sends branch and tag together (`docs/releasing.md`). `bun run beep release verify <tag>` says whether a tag may deploy"
    })
  ])
)

const tag = Argument.String("tag").pipe(Argument.withDescription("A release tag, v<major>.<minor>.<patch>"))

/** `release verify <tag>`: whether one tag may deploy, asked by hand. */
export const releaseVerifyCommand = Command.make("verify", { tag }, (args) =>
  Effect.flatMap(verifyTag(args.tag), emit(tagSentence))
).pipe(
  Command.withDescription(
    "Whether a tag may deploy production: an annotated v<major>.<minor>.<patch> on origin/release/<major>.<minor>"
  ),
  example({ words: "v1.2.0", does: "Says whether v1.2.0 may deploy production" })
)

const branch = Argument.String("branch").pipe(Argument.withDescription("The release branch CI passed on"))
const commit = Argument.String("commit").pipe(Argument.withDescription("The commit CI checked, its full hash"))
const output = Flag.String("output").pipe(
  Flag.withDescription("A file to add `tag=<tag>` to when the commit may deploy: a workflow step's $GITHUB_OUTPUT"),
  Flag.optional
)

/**
 * `release verify-head <branch> <commit>`: the deploy workflow's guard, run from main's copy of the code after CI
 * passed on a release branch. It says whether that commit carries a release tag that may deploy, and tells the
 * workflow which.
 */
export const releaseVerifyHeadCommand = Command.make(
  "verify-head",
  { branch, commit, output },
  Effect.fnUntraced(function* (args): Effect.fn.Return<number, RepoError | CheckFailed, Repo> {
    const repo = yield* Repo
    const findings = yield* verifyHead({ branch: args.branch, commit: args.commit })
    const tag = deployable(findings)
    if (O.isSome(args.output) && O.isSome(tag)) {
      const file = repo.resolve(args.output.value)
      const before = (yield* repo.exists(file)) ? yield* repo.text(file) : ""
      yield* repo.write(file, `${before}tag=${tag.value}\n`)
    }
    return yield* emit(tagSentence)(findings)
  })
).pipe(
  Command.withDescription(
    "Whether the head of a release branch carries a release tag that may deploy production; none is not an error"
  ),
  example({
    words: 'release/1.2 "$GITHUB_SHA" --output "$GITHUB_OUTPUT"',
    does: "Adds tag=<tag> to the step's outputs when the head of release/1.2 carries a tag that may deploy"
  })
)

/** The `release` group. */
export const releaseCommand = Command.make("release").pipe(
  Command.withDescription("Releases: cut one, and check the tag a production deploy starts from"),
  example({ words: "--help", does: "Lists the release commands" }),
  Command.withSubcommands([releaseCutCommand, releaseVerifyCommand, releaseVerifyHeadCommand])
)
