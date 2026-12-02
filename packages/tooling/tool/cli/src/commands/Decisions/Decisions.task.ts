/**
 * `decisions list` and `decisions move`: the list of decisions rendered from their files, since none is committed,
 * and the entries a branch added to a frozen log moved into files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { candidates, frozenPath } from "./Decisions.check.ts"
import type { Entry } from "./Decisions.rules.ts"
import {
  baseName,
  diffLines,
  entriesOf,
  field,
  fileText,
  folderFor,
  folderOf,
  isDecisionFile,
  logEntriesOf,
  rowEntry,
  slugOf
} from "./Decisions.rules.ts"
import { Decision, Frozen, MoveFinding } from "./Decisions.schema.ts"

/** A decision file's frontmatter, decoded as a `Decision`; none when a field is missing or its state is no state. */
const decisionOf = (input: { readonly file: string; readonly text: string }): O.Option<Decision> =>
  O.flatMap(
    O.all({
      title: field("title")(input.text),
      date: field("date")(input.text),
      state: field("state")(input.text)
    }),
    (said) => S.decodeUnknownOption(Decision)({ file: input.file, ...said })
  )

/**
 * The decisions of the packets named (all of them when none is), a folder at a time: each with its date, its state
 * and its title, oldest first.
 *
 * @category tasks
 */
export const listDecisions = Effect.fn("Decisions.list")(function* (
  packets: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const wanted = A.map(packets, (packet) => `${packet}/decisions`)
  const found = yield* candidates
  const files = A.filter(
    found,
    (file) => isDecisionFile(file) && (A.isReadonlyArrayEmpty(wanted) || A.contains(wanted, folderOf(file)))
  )
  const rows = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) => ({
        folder: folderOf(file),
        line: O.match(decisionOf({ file, text }), {
          onNone: () =>
            `  ${baseName(file)}: its frontmatter does not give a date, a state (open, answered or superseded) and a title; \`bun run beep docs check\` names what is missing`,
          onSome: (decision) =>
            `  ${decision.date}  ${Str.padEnd(10)(decision.state)}  ${decision.title}  (${baseName(file)})`
        })
      })),
    { concurrency: 1 }
  )
  if (A.isReadonlyArrayEmpty(rows)) return A.of("No decision files.")
  return pipe(
    A.groupBy(rows, (row) => row.folder),
    R.toEntries,
    A.sort(Order.mapInput(Order.String, ([folder]: readonly [string, unknown]) => folder)),
    A.flatMap(([folder, held]) =>
      A.prepend(
        A.map(held, (row) => row.line),
        `${folder}/`
      )
    )
  )
})

/**
 * The line each finding of a move prints.
 *
 * @category rendering
 */
export const moveSentence: (finding: MoveFinding) => Line = MoveFinding.match({
  Moved: ({ from, to }) => out(`decisions move  ${from}: an entry is now ${to}`),
  Unmovable: ({ file, text }) =>
    err(
      `decisions move FAIL  ${file}: this branch changed more than it added whole entries or rows of a table, at "${text}". A frozen log\n` +
        "    takes no edit: write the change as a new decision file that names the entry it corrects, and put the log back\n" +
        "    with `git checkout origin/main -- <file>`. Nothing was written for this log."
    ),
  Restored: ({ file }) => out(`decisions move  ${file} is as its base has it`),
  Nothing: () => out("decisions move  no frozen log differs from its base: nothing to move")
})

/** The first of `<folder>/<stem>.md`, `<stem>-2.md` and on that no file has yet. */
const freeName = Effect.fn("Decisions.freeName")(function* (wanted: {
  readonly folder: string
  readonly stem: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const { folder, stem } = wanted
  const repo = yield* Repo
  const names = A.map(A.range(1, 99), (n) => `${folder}/${stem}${n === 1 ? "" : `-${n}`}.md`)
  const taken = yield* Effect.forEach(names, (name) => repo.exists(repo.join(repo.root, name)), { concurrency: 1 })
  return yield* pipe(
    A.findFirst(A.zip(names, taken), ([, exists]) => !exists),
    O.match({
      onNone: () => RepoError.make({ path: folder, message: `${folder} has a hundred files named ${stem}.` }),
      onSome: ([name]) => Effect.succeed(name)
    })
  )
})

/**
 * Moves what this branch added to each frozen log into files of the folder beside it, word for word, and puts the log
 * back as `base` has it. A log this branch changed in any other way is left alone and named.
 *
 * @category tasks
 */
export const moveDecisions = Effect.fn("Decisions.move")(function* (
  base: string
): Effect.fn.Return<ReadonlyArray<MoveFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const pins = yield* repo.json(Frozen)(repo.join(repo.root, frozenPath))
  const today = yield* Effect.map(DateTime.now, DateTime.formatIsoDateUtc)

  const moveOne = Effect.fn("Decisions.moveOne")(function* (
    log: string
  ): Effect.fn.Return<ReadonlyArray<MoveFinding>, RepoError, Repo> {
    const shown = yield* repo.run("git", ["show", `${base}:${log}`], { cwd: repo.root })
    if (shown.code !== 0)
      return yield* RepoError.make({
        path: log,
        message: `Cannot read ${log} at ${base}: fetch it (git fetch origin main), or name another with --base.`
      })
    const path = repo.join(repo.root, log)
    const now = (yield* repo.exists(path)) ? yield* repo.text(path) : ""
    if (now === shown.stdout) return A.empty<MoveFinding>()
    const diff = yield* repo.run("git", ["diff", "--no-color", "-U0", base, "--", log], { cwd: repo.root })
    const changed = diffLines(diff.stdout)
    const added = entriesOf(changed.added)
    // A row added to a table of the log (the root log's decisions are rows) is an entry too, read under its heading.
    const fromRows = A.map(added.rows, (row) => ({ row, entry: rowEntry(now)(row) }))
    const unread = pipe(
      A.findFirst(fromRows, ({ entry }) => O.isNone(entry)),
      O.map(({ row }) => row)
    )
    const stray = pipe(
      changed.removed,
      O.orElse(() => added.stray),
      O.orElse(() => unread)
    )
    const entries = A.appendAll(A.getSomes(A.map(fromRows, ({ entry }) => entry)), added.entries)
    if (O.isSome(stray) || A.isReadonlyArrayEmpty(entries))
      return A.of<MoveFinding>(
        MoveFinding.cases.Unmovable.make({ file: log, text: O.getOrElse(stray, () => "(no whole entry)") })
      )
    const folder = folderFor(log)
    const type = logEntriesOf(log).type
    const moved = yield* Effect.forEach(
      entries,
      Effect.fnUntraced(function* (entry: Entry): Effect.fn.Return<MoveFinding, RepoError, Repo> {
        const date = O.getOrElse(entry.date, () => today)
        const to = yield* freeName({ folder, stem: `${date}-${slugOf(entry.title)}` })
        yield* repo.write(repo.join(repo.root, to), fileText({ entry, date, type }))
        const finding: MoveFinding = MoveFinding.cases.Moved.make({ from: log, to })
        return finding
      }),
      { concurrency: 1 }
    )
    yield* repo.write(path, shown.stdout)
    return A.append(moved, MoveFinding.cases.Restored.make({ file: log }))
  })

  const found = yield* Effect.forEach(A.sort(R.keys(pins), Order.String), moveOne, { concurrency: 1 })
  const all = A.flatten(found)
  return A.isReadonlyArrayEmpty(all) ? A.of<MoveFinding>(MoveFinding.cases.Nothing.make({})) : all
})
