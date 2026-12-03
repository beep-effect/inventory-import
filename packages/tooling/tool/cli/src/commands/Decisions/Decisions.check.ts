/**
 * The part of `docs check` that holds the decisions: the logs frozen on 2026-11-29 are byte for byte what was frozen
 * (`frozen.json` beside this file names each with its SHA-256), no new `DECISIONS.md` or `VERDICTS.md` appears, and a
 * file of a `decisions/` folder is named `<date>-<slug>.md` and says its type, title, date and state. No two files of
 * the repository's `decisions/` folders share a file name.
 *
 * A log is compared with a hash and not with `main`, so the answer is the tree's alone: the same on a branch, on
 * `main` and in a checkout with no history.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { baseName, field, isDecisionFile, isLog, isNamed, logNames, slugOfFile } from "./Decisions.rules.ts"
import { DecisionState, DecisionsFinding, Frozen } from "./Decisions.schema.ts"

/** Where the frozen logs are named, from the repository's root. */
export const frozenPath = "packages/tooling/tool/cli/src/commands/Decisions/frozen.json"

/** The folders a log or a decision may be in, from the root. */
const folders: ReadonlyArray<string> = ["explorations", "goals", "decisions", "verdicts"]

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const decisionsSentence: (finding: DecisionsFinding) => Line = DecisionsFinding.match({
  FrozenChanged: ({ file }) =>
    fail(
      `${file} is frozen and was changed. A new entry is its own file in the folder beside it, named <date>-<slug>.md:\n` +
        "    `bun run beep decisions move` cuts the entries this branch added out of the log into such files and puts the\n" +
        "    log back as main has it (explorations/merge-conflicts/decisions/2026-11-29-old-logs-frozen.md)."
    ),
  FrozenMissing: ({ file }) => fail(`${file} is frozen and is gone: put it back as main has it.`),
  NewLog: ({ file }) =>
    fail(
      `${file} is a new log. Write each decision as its own file, ${Str.replace(/[^/]+$/, "")(file)}decisions/<date>-<slug>.md, with\n` +
        "    type: Decision, title:, date: and state: (open, answered or superseded) in its frontmatter."
    ),
  Misnamed: ({ file }) =>
    fail(`${file} is not named <date>-<slug>.md (2026-11-29-ledgers-per-package.md): lower case, digits and hyphens.`),
  Unreadable: ({ file, field: name }) =>
    fail(
      `${file} has no usable '${name}' in its frontmatter. A decision says type: Decision, title:, date: (the day in its\n` +
        "    name) and state: (open, answered or superseded)."
    ),
  SharedName: ({ slug, files }) =>
    fail(
      `${A.length(files)} decision files have the slug ${slug}: ${A.join(files, ", ")}. A decision's slug, its file\n` +
        "    name without the date, is the repository's only one of it, so a `decision: <slug>` pointer names one file: add\n" +
        "    the packet's name to each slug (2026-12-03-the-documentation-brief-matches.md) with git mv, and follow every\n" +
        "    link to it."
    ),
  Held: ({ frozen, decisions: count }) =>
    out(
      `docs:check OK  ${frozen} frozen logs are as they were frozen; ${count} decision files are named, no two alike, and say their state`
    )
})

/** What one decision file's name and frontmatter lack; nothing when it is whole. */
const lacks: {
  (text: string): (file: string) => ReadonlyArray<DecisionsFinding>
  (file: string, text: string): ReadonlyArray<DecisionsFinding>
} = dual(2, (file: string, text: string): ReadonlyArray<DecisionsFinding> => {
  if (!isNamed(file)) return [DecisionsFinding.cases.Misnamed.make({ file })]
  const has: {
    (holds: (value: string) => boolean): (name: string) => ReadonlyArray<DecisionsFinding>
    (name: string, holds: (value: string) => boolean): ReadonlyArray<DecisionsFinding>
  } = dual(2, (name: string, holds: (value: string) => boolean): ReadonlyArray<DecisionsFinding> =>
    pipe(field(name)(text), O.exists(holds))
      ? A.empty()
      : [DecisionsFinding.cases.Unreadable.make({ file, field: name })]
  )
  return A.flatten([
    has("type", (value) => value === "Decision"),
    has("title", Str.isNonEmpty),
    has("date", (value) => Str.startsWith(value)(baseName(file))),
    has("state", S.is(DecisionState))
  ])
})

/** Every file under the folders a log or a decision may be in, and the logs at the root, each from the root. */
export const candidates: Effect.Effect<ReadonlyArray<string>, RepoError, Repo> = Effect.gen(function* () {
  const repo = yield* Repo
  const nested = yield* Effect.forEach(
    folders,
    (folder) =>
      repo.files(repo.join(repo.root, folder)).pipe(Effect.map(A.map((file) => repo.relative(file, repo.root)))),
    { concurrency: 1 }
  )
  const atRoot = yield* Effect.filter(logNames, (name) => repo.exists(repo.join(repo.root, name)), { concurrency: 1 })
  return A.sort(A.appendAll(atRoot, A.flatten(nested)), Order.String)
})

/**
 * The frozen logs against their hashes, new logs, and each decision file's name and frontmatter.
 *
 * @category rules
 */
export const decisions = Effect.fn("Decisions.check")(function* (): Effect.fn.Return<
  ReadonlyArray<DecisionsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const pinsFile = repo.join(repo.root, frozenPath)
  const pins = (yield* repo.exists(pinsFile)) ? yield* repo.json(Frozen)(pinsFile) : R.empty<string, string>()
  const files = yield* candidates
  const frozen = yield* Effect.forEach(
    A.sort(R.keys(pins), Order.String),
    Effect.fnUntraced(function* (file: string): Effect.fn.Return<ReadonlyArray<DecisionsFinding>, RepoError> {
      const path = repo.join(repo.root, file)
      if (!(yield* repo.exists(path)))
        return A.of<DecisionsFinding>(DecisionsFinding.cases.FrozenMissing.make({ file }))
      const hash = yield* Effect.flatMap(repo.bytes(path), repo.sha256)
      return pipe(R.get(pins, file), O.contains(hash))
        ? A.empty<DecisionsFinding>()
        : A.of<DecisionsFinding>(DecisionsFinding.cases.FrozenChanged.make({ file }))
    }),
    { concurrency: 1 }
  )
  const fresh = A.map(
    A.filter(files, (file) => isLog(file) && !R.has(pins, file)),
    (file) => DecisionsFinding.cases.NewLog.make({ file })
  )
  const own = A.filter(files, isDecisionFile)
  const unwhole = yield* Effect.forEach(
    own,
    (file) => Effect.map(repo.text(repo.join(repo.root, file)), (text) => lacks(file, text)),
    { concurrency: 1 }
  )
  const shared = A.map(
    A.filter(R.toEntries(A.groupBy(own, slugOfFile)), ([, named]) => A.length(named) > 1),
    ([slug, named]) => DecisionsFinding.cases.SharedName.make({ slug, files: named })
  )
  const refused = A.flatten([A.flatten(frozen), fresh, A.flatten(unwhole), shared])
  return A.isReadonlyArrayNonEmpty(refused)
    ? refused
    : A.of<DecisionsFinding>(
        DecisionsFinding.cases.Held.make({ frozen: A.length(R.keys(pins)), decisions: A.length(own) })
      )
})
