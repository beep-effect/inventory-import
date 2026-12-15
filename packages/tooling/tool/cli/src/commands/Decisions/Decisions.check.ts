/**
 * The part of `docs check` that holds the decisions: the frozen logs are byte for byte what was frozen
 * (`frozen.json` beside this file names each with its SHA-256), no new `DECISIONS.md` or `VERDICTS.md` appears, and a
 * file of a `decisions/` folder is named `<date>-<slug>.md` and says its type, title, date and state. No two files of
 * the repository's `decisions/` folders share a file name.
 *
 * **Details**
 *
 * A log is compared with a hash and not with `main`, so the answer is the tree's alone: the same on a branch, on
 * `main` and in a checkout with no history. A decision file is compared with `main` (`Freeze.check.ts`).
 *
 * Supersession is held at both ends here (`Supersession.rules.ts`): an entry of `supersedes:` names a decision and is
 * answered by the old decision's `superseded_by:`, which `bun run beep decisions supersede` writes; a mark answers a
 * `supersedes:`; `state: superseded` stands exactly where a mark names the whole decision; and an open decision
 * supersedes nothing. A value written before the freeze that would be refused now is kept only where `legacyValues`
 * names it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { FileType } from "@beep/schema/FileType"

import { RepoError } from "../../Cli.errors.ts"
import { Repo, readRepoTexts } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { DocumentGraph } from "../Docs/Corpus.schema.ts"
import { Frontmatter } from "../Docs/Corpus.schema.ts"
import { corpusFiles } from "../Docs/Corpus.service.ts"
import { commandHistory, sweepHistory, verdictsOrigin } from "../Docs/Origins.rules.ts"
import { confirmations } from "./Confirmation.rules.ts"
import { baseName, field, isDecisionFile, isLog, isNamed, slugOfFile } from "./Decisions.rules.ts"
import { DecisionState, DecisionsFinding, Frozen } from "./Decisions.schema.ts"
import { supersession } from "./Supersession.rules.ts"

/**
 * Where the frozen logs are named, from the repository's root.
 *
 * @category constants
 */
export const frozenPath = "packages/tooling/tool/cli/src/commands/Decisions/frozen.json"

/** The folders a log or a decision may be in, from the root. */
const folders: ReadonlyArray<string> = ["explorations", "goals", "decisions", "verdicts"]

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/** How a link field is written. */
const listed =
  '    supersedes:\n      - "explorations/<packet>/decisions/<date>-<slug>"\n      - "decisions/<date>-<slug>#<the part, in your words>"'

/**
 * The line each finding prints.
 *
 * @category formatting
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
  IrregularPath: ({ file }) => fail(irregularSentence(file)),
  Misplaced: ({ file, line }) =>
    fail(
      `${file}:${line}: move this Decision to a decisions folder under a dated name, for example decisions/2026-12-03-a-choice.md.`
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
  LinkUnread: ({ file, line, key, said }) =>
    fail(
      `${file}:${line}: ${key}: is no list of decisions named (${said}). Write each as its path from the root without\n` +
        `    .md, a part after #, one a line:\n${listed}`
    ),
  NotADecision: ({ file, line, named }) =>
    fail(
      `${file}:${line}: supersedes: names ${named}, and ${Str.replace(/#.*$/, "")(named)}.md is no decision. Name a decision\n` +
        "    file by its path from the root without .md (explorations/knowledge-format/decisions/2026-12-03-a-decision-is-named-by-its-path-without-md.md)."
    ),
  Unmarked: ({ file, by, entry }) =>
    fail(
      `${file} is superseded by ${by}, whose supersedes: names it, and its superseded_by: does not say so (${entry}).\n` +
        `    Run \`bun run beep decisions supersede ${by}\`, which writes the mark; never write it by hand.`
    ),
  Unclaimed: ({ file, line, entry }) =>
    fail(
      `${file}:${line}: superseded_by: names ${entry}, whose supersedes: does not name this decision so. The mark is the\n` +
        "    command's answer to a new decision's supersedes:: write the supersedes: in the new decision and run\n" +
        "    `bun run beep decisions supersede <new file>`, or take the entry out."
    ),
  SelfNamed: ({ file, line }) =>
    fail(
      `${file}:${line}: supersedes: names this decision itself. A decision supersedes an earlier one; name that one, or\n` +
        "    take the entry out."
    ),
  ConfirmationRefused: ({ file, line, said }) =>
    fail(`${file}:${line}: confirms: ${said} Example: confirms: ["decisions/2026-12-01-a-choice"].`),
  OpenSupersedes: ({ file, line }) =>
    fail(
      `${file}:${line}: supersedes: on a decision whose state is open. An open decision supersedes nothing: what it names\n` +
        "    stays in force until this one is answered. Write supersedes: once it says state: answered, then run\n" +
        "    `bun run beep decisions supersede <this file>` (explorations/knowledge-format/decisions/2026-12-03-an-open-decision-supersedes-nothing.md)."
    ),
  Circular: ({ file, line, named }) =>
    fail(
      `${file}:${line}: supersedes: names ${named} whole, which supersedes this one whole in turn (perhaps through\n` +
        "    others), so none of them would stand. Name in supersedes: only the decisions this one replaces."
    ),
  StateStale: ({ file, line }) =>
    fail(
      `${file}:${line}: its superseded_by: names a decision that replaces the whole of it, and state: is not superseded.\n` +
        "    Run `bun run beep decisions supersede`, which sets it (explorations/knowledge-format/decisions/2026-12-03-a-superseded-decisions-state.md)."
    ),
  StateUnmarked: ({ file, line }) =>
    fail(
      `${file}:${line}: state: superseded, and no decision replaces the whole of it. A decision is superseded by a new\n` +
        "    one whose supersedes: names it, then `bun run beep decisions supersede <new file>` marks it; one replaced in\n" +
        "    part stays answered (explorations/knowledge-format/decisions/2026-12-03-a-superseded-decisions-state.md)."
    ),
  Held: ({ frozen, decisions: count, supersessions }) =>
    out(
      `docs:check OK  ${frozen} frozen logs are as they were frozen; ${count} decision files are named, no two alike, and say their state; ${supersessions} entries of supersedes: are answered by superseded_by:`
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
    has("state", DecisionState.is)
  ])
})

/**
 * The repair shared by the check and both lists.
 *
 * @category formatting
 */
export const irregularSentence = (file: string): string =>
  `${file}: a decision must be a regular file in a real folder. Put the file itself there and replace any symbolic link in its path.`

/** The paths whose file type matters to the decision inventory. */
const decisionPath = (file: string) => {
  const root = A.head(Str.split("/")(file))
  const log = isLog(file) && (!Str.includes("/")(file) || O.exists(root, (name) => A.contains(folders, name)))
  const decision = isDecisionFile(file)
  const folder = /^(?:(?:explorations|goals)\/[^/]+\/)?decisions$/.test(file)
  const packet = /^(?:explorations|goals)\/[^/]+$/.test(file)
  const top = /^(?:explorations|goals)$/.test(file)
  return { file, log, decision, folder, top, relevant: A.contains([log, decision, folder, packet, top], true) }
}

/**
 * Regular candidates and paths that cannot hold decisions, optionally scoped to selected folders.
 *
 * @category programs
 */
export const inventory = Effect.fn("Decisions.inventory")(function* (options?: {
  readonly wanted?: ReadonlyArray<string> | undefined
  readonly members?: ReadonlyArray<string> | undefined
}): Effect.fn.Return<
  { readonly files: ReadonlyArray<string>; readonly irregular: ReadonlyArray<string> },
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const wanted = options?.wanted
  const inScope = (file: string) =>
    wanted === undefined ||
    A.some(wanted, (folder) => folder === file || Str.startsWith(`${file}/`)(folder) || folder === repo.dirname(file))
  const members = options?.members ?? (yield* corpusFiles())
  const scoped = Iterable.filter<string>(members, inScope)
  const paths = Iterable.map(scoped, decisionPath)
  const candidates = yield* Effect.filterMapEffect(
    Iterable.filter(paths, (kind) => kind.relevant),
    Effect.fnUntraced(function* (
      kind: ReturnType<typeof decisionPath>
    ): Effect.fn.Return<Result.Result<{ readonly file: string; readonly regular: boolean }, void>, RepoError> {
      const { file } = kind
      const path = repo.join(repo.root, file)
      const info = yield* fs
        .lstat(path)
        .pipe(Effect.mapError((cause) => RepoError.make({ path: file, message: cause.message })))
      if (kind.log) return Result.succeed({ file, regular: true })
      if (kind.decision) return Result.succeed({ file, regular: FileType.is.File(info.type) })
      if (kind.folder) return Result.succeed({ file, regular: false })
      if (!FileType.is.SymbolicLink(info.type)) return Result.failVoid
      if (kind.top) return Result.succeed({ file, regular: false })
      if (yield* repo.exists(repo.join(path, "decisions")))
        return Result.succeed({ file: `${file}/decisions`, regular: false })
      return Result.failVoid
    }),
    { concurrency: 1 }
  )
  const [files, irregular] = A.partition(candidates, ({ file, regular }) =>
    regular ? Result.succeed(file) : Result.fail(file)
  )
  return { files: A.sort(files, Order.String), irregular: A.sort(irregular, Order.String) }
})

/**
 * The frozen log inventory shared by the freeze check and packet membership.
 *
 * @category programs
 */
export const frozenLogs = Effect.fn("Decisions.frozenLogs")(function* (): Effect.fn.Return<Frozen, RepoError, Repo> {
  const repo = yield* Repo
  const path = repo.join(repo.root, frozenPath)
  return (yield* repo.exists(path)) ? yield* repo.json(Frozen)(path) : R.empty<string, string>()
})

/**
 * Whether a frozen log is the verdicts log as it stood before its split: its original hash under its later pin, in a
 * tree that has the command history and not yet the sweep history.
 */
const isOriginalVerdicts = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly hash: string
  readonly pinned: O.Option<string>
}): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* Repo
  return (
    input.file === verdictsOrigin.path &&
    input.hash === verdictsOrigin.before &&
    O.contains(input.pinned, verdictsOrigin.after) &&
    (yield* repo.exists(repo.join(repo.root, commandHistory))) &&
    !(yield* repo.exists(repo.join(repo.root, sweepHistory)))
  )
})

/**
 * The frozen logs against their hashes, new logs, and each decision file's name and frontmatter.
 *
 * @category programs
 */
export const decisions = Effect.fn("Decisions.check")(function* (corpus?: {
  readonly members: ReadonlyArray<string>
  readonly graph: DocumentGraph
}): Effect.fn.Return<ReadonlyArray<DecisionsFinding>, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const pins = yield* frozenLogs()
  const { files, irregular } = yield* inventory({ members: corpus?.members })
  const frozen = yield* Effect.forEach(
    A.sort(R.keys(pins), Order.String),
    Effect.fnUntraced(function* (file: string): Effect.fn.Return<ReadonlyArray<DecisionsFinding>, RepoError, Repo> {
      const path = repo.join(repo.root, file)
      if (!(yield* repo.exists(path)))
        return A.of<DecisionsFinding>(DecisionsFinding.cases.FrozenMissing.make({ file }))
      const hash = yield* Effect.flatMap(repo.bytes(path), repo.sha256)
      const pinned = R.get(pins, file)
      const originalVerdicts = yield* isOriginalVerdicts({ file, hash, pinned })
      return O.contains(pinned, hash) || originalVerdicts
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
  const read = yield* readRepoTexts(own)
  const shared = A.map(
    A.filter(R.toEntries(A.groupBy(own, slugOfFile)), ([, named]) => A.length(named) > 1),
    ([slug, named]) => DecisionsFinding.cases.SharedName.make({ slug, files: named })
  )
  const unwhole = A.map(read, ({ file, text }) => lacks(file, text))
  const superseded = supersession(read)
  const misplaced =
    corpus === undefined
      ? []
      : A.flatMap(corpus.graph.documents.pipe(HashMap.values, A.fromIterable), (doc) =>
          !isDecisionFile(doc.path) && O.contains(doc.type, "Decision") && Frontmatter.guards.Mapping(doc.frontmatter)
            ? [
                DecisionsFinding.cases.Misplaced.make({
                  file: doc.path,
                  line: O.getOrElse(R.get(doc.frontmatter.keys, "type"), () => 1)
                })
              ]
            : []
        )
  const refused = A.flatten([
    misplaced,
    A.map(irregular, (file) => DecisionsFinding.cases.IrregularPath.make({ file })),
    A.flatten(frozen),
    fresh,
    A.flatten(unwhole),
    shared,
    superseded.findings,
    confirmations(superseded.linked).findings
  ])
  return A.isReadonlyArrayNonEmpty(refused)
    ? refused
    : A.of<DecisionsFinding>(
        DecisionsFinding.cases.Held.make({
          frozen: A.length(R.keys(pins)),
          decisions: A.length(own),
          supersessions: superseded.answered
        })
      )
})
