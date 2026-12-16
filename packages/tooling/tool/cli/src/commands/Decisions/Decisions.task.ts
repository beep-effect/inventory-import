/**
 * `decisions list` and `decisions move`: the list of decisions rendered from their files, since none is committed,
 * and the entries a branch added to a frozen log moved into files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { Agreement } from "@beep/agent-record-model/Outcome"

import { RepoError } from "../../Cli.errors.ts"
import { Repo, readRepoTexts } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { bodyOf, frontmatterOf } from "../Docs/Corpus.rules.ts"
import { Frontmatter } from "../Docs/Corpus.schema.ts"
import { choiceOf } from "./Choice.rules.ts"
import { confirmations } from "./Confirmation.rules.ts"
import { frozenPath, inventory, irregularSentence } from "./Decisions.check.ts"
import type { DecisionEntry } from "./Decisions.rules.ts"
import {
  baseName,
  decisionOf,
  diffLines,
  entriesOf,
  fileText,
  folderFor,
  folderOf,
  isDecisionFile,
  logEntriesOf,
  rowEntry,
  slugOf
} from "./Decisions.rules.ts"
import type { Linked } from "./Decisions.schema.ts"
import { ChoiceKey, ChoiceRow, DecisionState, Frozen, MoveFinding, agreementOf, isOffered } from "./Decisions.schema.ts"
import { freeze, freezeSentence } from "./Freeze.check.ts"
import { linkedOf, stateOf } from "./Supersession.rules.ts"

/**
 * A packet's decisions folder: `<packet>/decisions`, or the root's own `decisions` when the packet named is it.
 *
 * **Example** (Locating an exploration’s decision directory)
 *
 * ```ts
 * import { decisionsFolderOf } from "./Decisions.task.ts"
 *
 * decisionsFolderOf("explorations/knowledge-format") // => "explorations/knowledge-format/decisions"
 * decisionsFolderOf("decisions") // => "decisions"
 * ```
 *
 * @category converting
 */
export const decisionsFolderOf = (packet: string): string => (packet === "decisions" ? packet : `${packet}/decisions`)

/**
 * The decisions of the packets named (all of them when none is), a folder at a time: each with its date, its state
 * and its title, oldest first.
 *
 * @category programs
 */
export const listDecisions = Effect.fn("Decisions.list")(function* (
  packets: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const wanted = A.map(packets, (packet) => `${packet}/decisions`)
  const { files: found, irregular } = yield* inventory({
    wanted: A.isReadonlyArrayEmpty(packets) ? undefined : A.map(packets, decisionsFolderOf)
  })
  const skipped = A.map(irregular, (path) => `Skipped ${irregularSentence(path)}`)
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
            `  ${DateTime.formatIsoDateUtc(decision.date)}  ${Str.padEnd(10)(decision.state)}  ${decision.title}  (${baseName(file)})`
        })
      })),
    { concurrency: 1 }
  )
  if (A.isReadonlyArrayEmpty(rows)) return A.append(skipped, "No decision files.")
  return pipe(
    A.groupBy(rows, (row) => row.folder),
    R.toEntries,
    A.sort(Order.mapInput(Order.String, ([folder]: readonly [string, unknown]) => folder)),
    A.flatMap(([folder, held]) =>
      A.prepend(
        A.map(held, (row) => row.line),
        `${folder}/`
      )
    ),
    (lines) => A.appendAll(skipped, lines)
  )
})

/** One answered decision of the list against the recommendation, as two lines: the decision, then its fields. */
const againstLines = (row: ChoiceRow): ReadonlyArray<string> => {
  const { choice } = row
  const said = (value: O.Option<string>): string =>
    O.match(value, { onNone: () => "(not said)", onSome: (text) => `"${text}"` })
  const outside = O.isNone(choice.options)
    ? " (offered options unknown)"
    : O.exists(choice.answer, (label) => !isOffered({ options: choice.options, label }))
      ? O.contains(choice.chose, "benjamin")
        ? " (outside the options: Benjamin answered in his own words)"
        : " (outside the options)"
      : ""
  const who: string = O.getOrElse(choice.chose, () => "(not said)")
  const how = O.match(choice.asked, { onNone: () => "", onSome: (asked) => `, asked: ${asked}` })
  return [
    `  ${row.file}  ${row.title}`,
    `      recommended: ${said(choice.recommended)}; answer: ${said(choice.answer)}${outside}; chose: ${who}${how}`
  ]
}

const wantedFolders = (packets: ReadonlyArray<string>) =>
  A.map(
    A.filter(packets, (packet) => /^(?:decisions|(?:explorations|goals)\/(?!\.{1,2}$)[^/]+)$/.test(packet)),
    decisionsFolderOf
  )

const choiceFiles = Effect.fn("Decisions.choiceFiles")(function* (packets: ReadonlyArray<string>): Effect.fn.Return<
  {
    readonly files: ReadonlyArray<{ readonly file: string; readonly text: string }>
    readonly irregular: ReadonlyArray<string>
  },
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const { files, irregular } = yield* inventory({
    wanted: A.isReadonlyArrayEmpty(packets) ? undefined : wantedFolders(packets)
  })
  const read = yield* readRepoTexts(A.filter(files, isDecisionFile))
  return { files: read, irregular }
})

/** The historical prose spellings that record delegation without choice fields. */
const reportsDelegation = (text: string): boolean => {
  const body = Str.replace(/\s+/g, " ")(bodyOf(text).text)
  return (
    /\b(?:Benjamin delegated (?:this decision|these decisions|the night's decisions)|he had delegated that night's decisions) to the orchestrator\b/i.test(
      body
    ) || /\borchestrator session reported that Benjamin had delegated decisions to it\b/i.test(body)
  )
}

/**
 * Return report lines of delegated answers with the decisions that confirm them, including confirmations outside the requested packets.
 *
 * @category programs
 */
export const listUnconfirmed = Effect.fn("Decisions.listUnconfirmed")(function* (
  packets: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
  const { files, irregular } = yield* choiceFiles([])
  const linked = linkedOf(files)
  const witnesses = A.map(
    A.filter(linked, (one) => R.has(one.fields, "confirms")),
    (one) => one.file
  )
  const findings = A.isReadonlyArrayEmpty(witnesses) ? [] : yield* freeze()
  const refused = A.filter(
    A.filter(findings, (finding) => "file" in finding),
    (finding) => A.contains(witnesses, finding.file)
  )
  const { byTarget } = confirmations(linked)
  const wanted = wantedFolders(packets)
  const bodies = R.fromEntries(A.map(files, ({ file, text }) => [file, text] as const))
  const sections = [
    ["Unconfirmed", "Unconfirmed delegated choices"],
    ["Confirmed", "Confirmed delegated choices"],
    ["ConfirmedLegacy", "Confirmed choices without who-chose fields"],
    ["Legacy", "Cannot tell who chose from fields; legacy evidence of delegation"]
  ] as const
  type Section = (typeof sections)[number][0]
  const witnessesFor = (file: string) => {
    const candidates = O.getOrElse(R.get(byTarget, file), () => [])
    const edges = A.filter(candidates, (edge) => !A.some(refused, (finding) => finding.file === edge.by))
    const active = A.filter(edges, (edge) => edge.superseded !== true)
    const superseded = A.filter(edges, (edge) => edge.superseded)
    const by = A.map(active, (edge) => edge.by)
    const former = A.map(superseded, (edge) => edge.by)
    const witness = A.isReadonlyArrayNonEmpty(by) ? `  confirmed by ${A.join(by, ", ")}` : ""
    const previously = A.isReadonlyArrayNonEmpty(former)
      ? `  formerly confirmed by superseded decision ${A.join(former, ", ")}`
      : ""
    return { by, former, witness, previously }
  }
  const inReport = (one: Linked) =>
    O.contains(one.type, "Decision") && (A.isReadonlyArrayEmpty(packets) || A.contains(wanted, folderOf(one.file)))
  const titleAndDate = (one: Linked) => {
    const title = typeof one.fields.title === "string" ? one.fields.title : baseName(one.file)
    const date = typeof one.fields.date === "string" ? one.fields.date : "(not said)"
    return `${title}  ${date}`
  }
  const grouped = Iterable.groupBy(
    Iterable.flatMap(
      Iterable.filter(linked, inReport),
      (one): ReadonlyArray<{ readonly section: Section; readonly line: string }> => {
        const { by, former, witness, previously } = witnessesFor(one.file)
        const { choice } = choiceOf(one.fields)
        if (O.contains(choice.chose, "orchestrator")) {
          const line = `  ${one.file}  ${titleAndDate(one)}  answer: ${O.getOrElse(choice.answer, () => "(not said)")}${witness}${previously}`
          return [{ section: A.isReadonlyArrayNonEmpty(by) ? "Confirmed" : "Unconfirmed", line }]
        }
        if (A.some(ChoiceKey.literals, (key) => R.has(one.fields, key))) return []
        if (A.isReadonlyArrayNonEmpty(by))
          return [{ section: "ConfirmedLegacy", line: `  ${one.file}${witness}${previously}` }]
        if (A.isReadonlyArrayNonEmpty(former) || O.exists(R.get(bodies, one.file), reportsDelegation))
          return [{ section: "Legacy", line: `  ${one.file}${previously}` }]
        return []
      }
    ),
    (row) => row.section
  )
  return [
    ...A.map(irregular, (path) => `Skipped ${irregularSentence(path)}`),
    ...A.map(refused, (finding) => `Skipped confirmation: ${freezeSentence(finding).text}`),
    ...A.flatMap(sections, ([section, heading]) => {
      const lines = A.map(grouped[section] ?? [], (row) => row.line)
      return [`${heading} (${lines.length}):`, ...lines]
    })
  ]
})

/**
 * The answered decisions of the packets named (every decisions folder when none is), by their agreement with the
 * recommendation: those taken against it, each with what was recommended, what was answered and who chose; then how
 * many it cannot tell, each file listed (a decision without the fields, as every one written before them is); then how
 * many agree. An open decision has no answer yet and is only counted. Agreement is `agreementOf`'s.
 *
 * @category programs
 */
export const listAgainst = Effect.fn("Decisions.listAgainst")(function* (
  packets: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
  const { files, irregular } = yield* choiceFiles(packets)
  const read = A.map(files, ({ file, text }) => {
    const frontmatter = frontmatterOf(text)
    const fields = Frontmatter.guards.Mapping(frontmatter) ? frontmatter.fields : R.empty<string, unknown>()
    return {
      state: stateOf(fields),
      row: ChoiceRow.make({
        file,
        title: typeof fields.title === "string" ? fields.title : baseName(file),
        choice: choiceOf(fields).choice
      })
    }
  })
  const answered = A.map(
    A.filter(read, (one) =>
      O.exists(one.state, (state) => DecisionState.is.answered(state) || DecisionState.is.superseded(state))
    ),
    (one) => one.row
  )
  const by = (agreement: Agreement) => A.filter(answered, (row) => agreementOf(row.choice) === agreement)
  const against = by(Agreement.Enum.Against)
  const unknown = by(Agreement.Enum.Unknown)
  const agree = by(Agreement.Enum.Agree)
  const where = A.isReadonlyArrayEmpty(packets)
    ? "every decisions folder"
    : A.join(
        A.map(packets, (packet) => `${decisionsFolderOf(packet)}/`),
        ", "
      )
  const open = A.length(A.filter(read, (one) => O.exists(one.state, DecisionState.is.open)))
  const unread = A.filter(read, (one) => O.isNone(one.state))
  return A.flatten([
    [
      `${where}: ${A.length(answered)} answered decisions, ${A.length(against)} taken against the recommendation, ${A.length(unknown)} it cannot tell, ${A.length(agree)} agree; ${open} open, not answered yet, left out`
    ],
    A.map(irregular, (path) => `Skipped ${irregularSentence(path)}`),
    A.map(
      unread,
      (one) => `  ${one.row.file}: unreadable state; write open, answered or superseded. Left out of the counts.`
    ),
    [`Taken against the recommendation (${A.length(against)}):`],
    A.flatMap(against, againstLines),
    [`Cannot tell, without the who-chose fields (${A.length(unknown)}):`],
    A.map(unknown, (row) => `  ${row.file}`),
    [`Agree with the recommendation (${A.length(agree)}):`],
    A.map(agree, (row) => `  ${row.file}`)
  ])
})

/**
 * The line each finding of a move prints.
 *
 * @category formatting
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

/** Selects the first available Markdown filename, appending a number starting at two when the stem is taken. */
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
 * @category programs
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
    const entries = A.appendAll(
      A.filterMap(
        fromRows,
        Filter.fromPredicateOption(({ entry }) => entry)
      ),
      added.entries
    )
    if (O.isSome(stray) || A.isReadonlyArrayEmpty(entries))
      return A.of<MoveFinding>(
        MoveFinding.cases.Unmovable.make({ file: log, text: O.getOrElse(stray, () => "(no whole entry)") })
      )
    const folder = folderFor(log)
    const type = logEntriesOf(log).type
    const moved = yield* Effect.forEach(
      entries,
      Effect.fnUntraced(function* (entry: DecisionEntry): Effect.fn.Return<MoveFinding, RepoError, Repo> {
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
