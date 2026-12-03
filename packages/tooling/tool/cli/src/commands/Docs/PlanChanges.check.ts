/**
 * The part of `docs check` that holds a plan against `main`: a `goals/<goal>/PLAN.md` already on `main` changes, on a
 * branch, only in its status cells and in rows added to its tables. A row's other cells, a table's heading and every
 * line of prose stay as `main` has them, and no line of prose is added. A lane's counts, totals and notes go in a file
 * of the goal's `history/` folder, which a status cell may link to
 * (explorations/merge-conflicts/decisions/2026-12-03-plan-law-against-main.md).
 *
 * Two lanes that each wrote their count into a row, or their paragraph under a step, conflicted on the plan every
 * time: `goals/reference-grade/PLAN.md` 15 times and `goals/schema-and-unions/PLAN.md` three in the 300 merges after
 * step 10 of goals/merge-conflicts. A status cell is one word (`PlanStatus.check.ts`); this holds the rest of the plan.
 *
 * A plan's owner still reshapes it: a branch whose changed files are all Markdown (a closing note, a new blocker, a
 * re-planned step) is not compared. The comparison is with where the branch left `main` (the merge base of HEAD and
 * `origin/main`, else `main`), and the tree as it is on disk, so a check before a commit sees what the commit holds.
 * When HEAD and main have two merge bases, the one on main's own line (its first parents) is where the branch left
 * it: a pull request's run checks out GitHub's merge of the branch into main, and once main has merged the branch
 * too, the branch's last commit is the other merge base, often the newer, which `git merge-base` alone would take.
 * Main's changes since then would count as the branch's, and a branch of Markdown alone would be refused another
 * goal's plan lines.
 * A plan `main` does not hold (a goal graduating on the branch) comes in whole. Outside a git repository nothing is
 * compared; a checkout with no `main`, or a shallow one, is refused, since the comparison would pass in silence.
 *
 * What it does not see: a table is known by its heading, so a table whose heading changed reads as one removed and one
 * added, and is refused as both; a row is known by its first cell, so a row whose first cell changed reads as one
 * removed and one added. A line of prose moved within the plan, unchanged, is no change.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { MarkdownTableRow } from "../../Text.schema.ts"
import { isRule, isStatusHeading } from "./PlanStatus.check.ts"

const $I = $RepoCliId.create("commands/Docs/PlanChanges.check")

const file = S.String.pipe(S.annotateKey({ description: "The plan, from the repository's root" }))
const line = S.Int.pipe(S.annotateKey({ description: "The line, counted from 1, in the plan as it is now" }))

/**
 * What `docs check` finds when it holds the plans against `main`.
 *
 * @category schemas
 */
export const PlanChangesFinding = S.TaggedUnion({
  RowChanged: {
    file,
    line,
    key: S.String.pipe(S.annotateKey({ description: "The row's first cell" }))
  },
  RowRemoved: {
    file,
    key: S.String.pipe(S.annotateKey({ description: "The first cell of the row main has and the plan has not" }))
  },
  TableRemoved: {
    file,
    heading: S.String.pipe(S.annotateKey({ description: "The heading row of main's table, as main writes it" }))
  },
  TableAdded: { file, line },
  ProseAdded: { file, line },
  ProseRemoved: {
    file,
    text: S.String.pipe(S.annotateKey({ description: "The line of prose main has, changed or gone on the branch" }))
  },
  Uncompared: {
    problem: S.String.pipe(S.annotateKey({ description: "Why the plans could not be compared with main" }))
  },
  NotCompared: {
    why: S.String.pipe(S.annotateKey({ description: "Why nothing needed comparing" }))
  },
  Held: {
    plans: S.Int.pipe(S.annotateKey({ description: "How many plans main holds that the branch changed" }))
  }
}).pipe(
  $I.annoteSchema("PlanChangesFinding", {
    description: "A plan that differs from main beyond its status cells and new rows, or that every plan holds"
  })
)

/**
 * The decoded value of `PlanChangesFinding`.
 *
 * @category models
 */
export type PlanChangesFinding = typeof PlanChangesFinding.Type
/** `PlanChangesFinding` on the wire. */
export declare namespace PlanChangesFinding {
  export type RowChanged = Extract<PlanChangesFinding, { readonly _tag: "RowChanged" }>
  export namespace RowChanged {
    export interface Encoded {
      readonly _tag: "RowChanged"
      readonly file: string
      readonly line: number
      readonly key: string
    }
  }
  export type RowRemoved = Extract<PlanChangesFinding, { readonly _tag: "RowRemoved" }>
  export namespace RowRemoved {
    export interface Encoded {
      readonly _tag: "RowRemoved"
      readonly file: string
      readonly key: string
    }
  }
  export type TableRemoved = Extract<PlanChangesFinding, { readonly _tag: "TableRemoved" }>
  export namespace TableRemoved {
    export interface Encoded {
      readonly _tag: "TableRemoved"
      readonly file: string
      readonly heading: string
    }
  }
  export type TableAdded = Extract<PlanChangesFinding, { readonly _tag: "TableAdded" }>
  export namespace TableAdded {
    export interface Encoded {
      readonly _tag: "TableAdded"
      readonly file: string
      readonly line: number
    }
  }
  export type ProseAdded = Extract<PlanChangesFinding, { readonly _tag: "ProseAdded" }>
  export namespace ProseAdded {
    export interface Encoded {
      readonly _tag: "ProseAdded"
      readonly file: string
      readonly line: number
    }
  }
  export type ProseRemoved = Extract<PlanChangesFinding, { readonly _tag: "ProseRemoved" }>
  export namespace ProseRemoved {
    export interface Encoded {
      readonly _tag: "ProseRemoved"
      readonly file: string
      readonly text: string
    }
  }
  export type Uncompared = Extract<PlanChangesFinding, { readonly _tag: "Uncompared" }>
  export namespace Uncompared {
    export interface Encoded {
      readonly _tag: "Uncompared"
      readonly problem: string
    }
  }
  export type NotCompared = Extract<PlanChangesFinding, { readonly _tag: "NotCompared" }>
  export namespace NotCompared {
    export interface Encoded {
      readonly _tag: "NotCompared"
      readonly why: string
    }
  }
  export type Held = Extract<PlanChangesFinding, { readonly _tag: "Held" }>
  export namespace Held {
    export interface Encoded {
      readonly _tag: "Held"
      readonly plans: number
    }
  }
  export type Encoded =
    | RowChanged.Encoded
    | RowRemoved.Encoded
    | TableRemoved.Encoded
    | TableAdded.Encoded
    | ProseAdded.Encoded
    | ProseRemoved.Encoded
    | Uncompared.Encoded
    | NotCompared.Encoded
    | Held.Encoded
}

/** What every refusal says after its first line: where the words go instead, and how a plan is reshaped. */
const instead =
  "    On a branch that changes more than Markdown, a plan main holds changes only in its status cells and in rows\n" +
  "    added to its tables. A lane's counts, totals and notes go in goals/<goal>/history/<date>-<lane>.md, which the\n" +
  "    status cell may link to. To reshape a plan (a closing note, a blocker, a re-planned step), change it in a\n" +
  "    branch whose changed files are all Markdown\n" +
  "    (explorations/merge-conflicts/decisions/2026-12-03-plan-law-against-main.md)."

const refused = (said: string): Line => err(`docs:check FAIL  ${said}\n${instead}`)

/** A line of prose as a refusal quotes it: at most 80 characters. */
const quoted = (text: string): string => (Str.length(text) > 80 ? `${Str.slice(0, 77)(text)}...` : text)

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const planChangesSentence: (finding: PlanChangesFinding) => Line = PlanChangesFinding.match({
  RowChanged: ({ file, line, key }) =>
    refused(`${file}:${line}, the row '${key}', differs from main outside its status cell.`),
  RowRemoved: ({ file, key }) => refused(`${file} no longer has main's row '${key}'.`),
  TableRemoved: ({ file, heading }) => refused(`${file} no longer has main's table headed ${heading}.`),
  TableAdded: ({ file, line }) => refused(`${file}:${line} is a table main does not have.`),
  ProseAdded: ({ file, line }) => refused(`${file}:${line} is a line main does not have.`),
  ProseRemoved: ({ file, text }) => refused(`${file} changed or removed main's line '${quoted(text)}'.`),
  Uncompared: ({ problem }) => err(`docs:check FAIL  the plans could not be compared with main: ${problem}`),
  NotCompared: ({ why }) => out(`docs:check OK  the plans were not compared with main: ${why}`),
  Held: ({ plans }) =>
    out(
      `docs:check OK  the ${plans} plans main holds that this branch changes keep main's prose and rows but their status cells`
    )
})

/** The cells of a table's row; nothing when the line is not a row. */
const cellsOf = S.decodeOption(MarkdownTableRow)

/** One row of a table: its line, counted from 1, and its cells. */
interface Row {
  readonly line: number
  readonly cells: ReadonlyArray<string>
}

/** One table of a plan: its heading row's line and cells, the column of its status, and its rows. */
interface Table {
  readonly line: number
  readonly heading: ReadonlyArray<string>
  readonly status: O.Option<number>
  readonly rows: ReadonlyArray<Row>
}

/** A plan read as its tables and its lines of prose (every line not blank and in no table). */
interface Read {
  readonly tables: ReadonlyArray<Table>
  readonly prose: ReadonlyArray<Row>
}

/** A plan's text as its tables and lines of prose: a table is a row followed by a rule, and the rows under them. */
const readPlan = (text: string): Read => {
  const lines = Str.split("\n")(text)
  const step = ({ at, read }: { readonly at: number; readonly read: Read }): Read => {
    if (at >= A.length(lines)) return read
    const here = pipe(
      A.get(lines, at),
      O.getOrElse(() => "")
    )
    const heading = pipe(
      cellsOf(here),
      O.filter(() => pipe(A.get(lines, at + 1), O.exists(isRule)))
    )
    if (O.isSome(heading)) {
      const under = A.takeWhile(A.drop(lines, at + 2), (row) => O.isSome(cellsOf(row)))
      const table: Table = {
        line: at + 1,
        heading: heading.value,
        status: A.findFirstIndex(heading.value, isStatusHeading),
        rows: A.map(under, (row, offset) => ({
          line: at + 3 + offset,
          cells: pipe(cellsOf(row), O.getOrElse(A.empty<string>))
        }))
      }
      return step({ at: at + 2 + A.length(under), read: { ...read, tables: A.append(read.tables, table) } })
    }
    return step({
      at: at + 1,
      read: Str.isEmpty(Str.trim(here))
        ? read
        : { ...read, prose: A.append(read.prose, { line: at + 1, cells: [here] }) }
    })
  }
  return step({ at: 0, read: { tables: A.empty(), prose: A.empty() } })
}

/** A table's heading as one text, by which a table on main is found in the plan as it is now. */
const headingOf = (table: Table): string => `| ${A.join(table.heading, " | ")} |`

/** A row's first cell, by which a row on main is found in the plan as it is now. */
const keyOf = (row: Row): string =>
  pipe(
    A.head(row.cells),
    O.getOrElse(() => "")
  )

/** A row's cells but its status cell. */
const outsideStatus = ({
  row,
  status
}: {
  readonly row: Row
  readonly status: O.Option<number>
}): ReadonlyArray<string> =>
  O.match(status, {
    onNone: () => row.cells,
    onSome: (column) => A.filter(row.cells, (_, index) => index !== column)
  })

/** The n-th of the items with the same key, counted from 0, with that count beside each. */
const numbered = <T>({
  items,
  key
}: {
  readonly items: ReadonlyArray<T>
  readonly key: (item: T) => string
}): ReadonlyArray<readonly [string, T]> =>
  A.map(items, (item, index) => {
    const name = key(item)
    const before = A.length(A.filter(A.take(items, index), (other) => key(other) === name))
    return [`${before}\u0000${name}`, item] as const
  })

/** Each of the items found by its numbered key. */
const byKey = <T>(input: {
  readonly items: ReadonlyArray<T>
  readonly key: (item: T) => string
}): HashMap.HashMap<string, T> => HashMap.fromIterable(numbered(input))

/** The rows of one table on main against the same table now. */
const rowsAgainst = (input: {
  readonly file: string
  readonly before: Table
  readonly after: Table
}): ReadonlyArray<PlanChangesFinding> => {
  const now = byKey({ items: input.after.rows, key: keyOf })
  return A.flatMap(numbered({ items: input.before.rows, key: keyOf }), ([id, row]) =>
    O.match(HashMap.get(now, id), {
      onNone: () => [PlanChangesFinding.cases.RowRemoved.make({ file: input.file, key: keyOf(row) })],
      onSome: (kept) =>
        A.makeEquivalence(Str.Equivalence)(
          outsideStatus({ row, status: input.before.status }),
          outsideStatus({ row: kept, status: input.after.status })
        )
          ? A.empty<PlanChangesFinding>()
          : [PlanChangesFinding.cases.RowChanged.make({ file: input.file, line: kept.line, key: keyOf(row) })]
    })
  )
}

/** Main's lines of prose against the plan's now: a line now that main lacks is added; a line of main's left over is gone. */
const proseAgainst = (input: {
  readonly file: string
  readonly before: ReadonlyArray<Row>
  readonly after: ReadonlyArray<Row>
}): ReadonlyArray<PlanChangesFinding> => {
  const textOf = (row: Row): string =>
    pipe(
      A.head(row.cells),
      O.getOrElse(() => "")
    )
  const counted = A.reduce(input.before, HashMap.empty<string, number>(), (counts, row) =>
    HashMap.modifyAt(counts, textOf(row), (count) => O.some(O.getOrElse(count, () => 0) + 1))
  )
  const walked = A.reduce(
    input.after,
    { left: counted, added: A.empty<PlanChangesFinding>() },
    ({ left, added }, row) =>
      pipe(
        HashMap.get(left, textOf(row)),
        O.exists((count) => count > 0)
      )
        ? { left: HashMap.modify(left, textOf(row), (count) => count - 1), added }
        : {
            left,
            added: A.append(added, PlanChangesFinding.cases.ProseAdded.make({ file: input.file, line: row.line }))
          }
  )
  const gone = A.flatMap(
    A.filter(HashMap.toEntries(walked.left), ([, count]) => count > 0),
    ([text, count]) => A.makeBy(count, () => PlanChangesFinding.cases.ProseRemoved.make({ file: input.file, text }))
  )
  return A.appendAll(
    walked.added,
    A.filter(gone, () => true)
  )
}

/**
 * One plan as `main` holds it against the plan now: each of main's tables still there under the same heading, each of
 * its rows still there under the same first cell and unchanged but in its status cell, no table added, and main's
 * prose, no more and no less. Rows may be added to a table.
 *
 * @category rules
 */
export const planAgainstMain = (input: {
  readonly file: string
  readonly before: string
  readonly after: string
}): ReadonlyArray<PlanChangesFinding> => {
  const before = readPlan(input.before)
  const after = readPlan(input.after)
  const now = byKey({ items: after.tables, key: headingOf })
  const onMain = byKey({ items: before.tables, key: headingOf })
  const tables = A.flatMap(numbered({ items: before.tables, key: headingOf }), ([id, table]) =>
    O.match(HashMap.get(now, id), {
      onNone: () => [PlanChangesFinding.cases.TableRemoved.make({ file: input.file, heading: headingOf(table) })],
      onSome: (kept) => rowsAgainst({ file: input.file, before: table, after: kept })
    })
  )
  const added = A.flatMap(numbered({ items: after.tables, key: headingOf }), ([id, table]) =>
    HashMap.has(onMain, id)
      ? A.empty()
      : [PlanChangesFinding.cases.TableAdded.make({ file: input.file, line: table.line })]
  )
  return A.flatten([tables, added, proseAgainst({ file: input.file, before: before.prose, after: after.prose })])
}

/** A path from the root is a goal's plan. */
const isPlan = (path: string): boolean => /^goals\/[^/]+\/PLAN\.md$/.test(path)

/** The paths git answers, one per NUL. */
const pathsOf = (stdout: string): ReadonlyArray<string> => A.filter(Str.split("\0")(stdout), Str.isNonEmpty)

/**
 * Every plan main holds that this branch changes, against main.
 *
 * @category rules
 */
export const planChanges = Effect.fn("PlanChanges.check")(function* (): Effect.fn.Return<
  ReadonlyArray<PlanChangesFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const git = (args: ReadonlyArray<string>) => repo.run("git", args)
  const inside = yield* git(["rev-parse", "--is-inside-work-tree"])
  if (inside.code !== 0 || Str.trim(inside.stdout) !== "true") {
    return [PlanChangesFinding.cases.NotCompared.make({ why: "this folder is not a git checkout" })]
  }
  const mains = yield* Effect.forEach(
    ["origin/main", "main"],
    (ref) => git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]),
    { concurrency: 1 }
  )
  const main = A.findFirst(mains, (answer) => answer.code === 0)
  if (O.isNone(main)) {
    return [
      PlanChangesFinding.cases.Uncompared.make({
        problem: "neither origin/main nor main is here. Fetch it (git fetch origin main)."
      })
    ]
  }
  const shallow = yield* git(["rev-parse", "--is-shallow-repository"])
  if (Str.trim(shallow.stdout) === "true") {
    return [
      PlanChangesFinding.cases.Uncompared.make({
        problem:
          "the checkout is shallow, so where this branch left main may be missing. Fetch main's history (git fetch --unshallow origin main)."
      })
    ]
  }
  const head = yield* git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"])
  if (head.code !== 0) {
    return [PlanChangesFinding.cases.NotCompared.make({ why: "this checkout has no commit yet" })]
  }
  const mainSha = Str.trim(main.value.stdout)
  const merged = yield* git(["merge-base", "--all", "HEAD", mainSha])
  const bases = A.filter(A.map(Str.split("\n")(merged.stdout), Str.trim), Str.isNonEmpty)
  if (merged.code !== 0 || !A.isReadonlyArrayNonEmpty(bases)) {
    return [PlanChangesFinding.cases.NotCompared.make({ why: "HEAD shares no history with main" })]
  }
  const line = yield* git(["rev-list", "--first-parent", mainSha])
  const onLine = HashSet.fromIterable(A.map(Str.split("\n")(line.stdout), Str.trim))
  const base = pipe(
    A.findFirst(bases, (candidate) => HashSet.has(onLine, candidate)),
    O.getOrElse(() => A.headNonEmpty(bases))
  )
  const tracked = yield* git(["diff", "--name-only", "-z", base])
  const untracked = yield* git(["ls-files", "--others", "--exclude-standard", "-z"])
  const changed = A.dedupe(A.appendAll(pathsOf(tracked.stdout), pathsOf(untracked.stdout)))
  if (A.isReadonlyArrayNonEmpty(changed) && A.every(changed, Str.endsWith(".md"))) {
    return [
      PlanChangesFinding.cases.NotCompared.make({
        why: "every file this branch changes is Markdown, so a plan may be reshaped"
      })
    ]
  }
  const plans = A.sort(A.filter(changed, isPlan), Order.String)
  const read = yield* Effect.forEach(
    plans,
    Effect.fnUntraced(function* (
      plan: string
    ): Effect.fn.Return<O.Option<ReadonlyArray<PlanChangesFinding>>, RepoError> {
      const shown = yield* git(["show", `${base}:${plan}`])
      const path = repo.join(repo.root, plan)
      if (shown.code !== 0 || !(yield* repo.exists(path))) return O.none()
      const after = yield* repo.text(path)
      return O.some(planAgainstMain({ file: plan, before: shown.stdout, after }))
    }),
    { concurrency: 1 }
  )
  const compared = A.getSomes(read)
  const found = A.flatten(compared)
  return A.isReadonlyArrayNonEmpty(found)
    ? found
    : A.of<PlanChangesFinding>(PlanChangesFinding.cases.Held.make({ plans: A.length(compared) }))
})
