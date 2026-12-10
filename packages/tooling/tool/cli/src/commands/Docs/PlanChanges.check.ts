/**
 * Compares an existing goal plan with its version on main. A branch may change status cells and append table rows. A row's other cells, a table's heading and every
 * line of prose stay as `main` has them, and no line of prose is added. A lane's counts, totals and notes go in a file
 * of the goal's `history/` folder, which a status cell may link to.
 *
 * **Details**
 *
 * Two lanes that each wrote their count into a row, or their paragraph under a step, conflicted on the plan every
 * time. A status cell is one word (`PlanStatus.check.ts`); this holds the rest of the plan.
 *
 * A plan's owner still reshapes it: a branch whose changed files are all Markdown (a closing note, a new blocker, a
 * re-planned step) is not compared. The comparison is with where the branch left `main` (the merge base of HEAD and
 * `origin/main`, else `main`; of two merge bases, the one on main's own line; in a merge group, the commit the group
 * was built on, so the groups queued ahead are not counted as this one's), and the tree as it is on disk, so a check
 * before a commit sees what the commit holds: `AgainstMain.task.ts` finds it, for this law and the freeze of the
 * decisions alike. A plan `main` does not hold (a goal graduating on the branch) comes in whole. Outside a git
 * repository nothing is compared; a checkout with no `main`, or a shallow one, is refused, since the comparison would
 * pass in silence.
 *
 * What it does not see: a table is known by its heading, so a table whose heading changed reads as one removed and one
 * added, and is refused as both; a row is known by its first cell, so a row whose first cell changed reads as one
 * removed and one added. A line of prose moved within the plan, unchanged, is no change. A link whose target is not
 * in the tree is not prose: the comparison reads it as its words, so a branch that deletes the file may take the
 * link out and change nothing else.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { MainBase } from "./AgainstMain.schema.ts"
import { againstMain } from "./AgainstMain.task.ts"
import { planTables } from "./PlanStatus.check.ts"

const file = S.String.pipe(S.annotateKey({ description: "The plan, from the repository's root" }))
const line = S.Int.pipe(S.annotateKey({ description: "The line, counted from 1, in the plan as it is now" }))

/**
 * A plan that differs from main beyond its status cells and new rows, or that every plan holds
 *
 * **Details**
 *
 * What `docs check` finds when it holds the plans against `main`.
 *
 * @category models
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
  $I.annotate("PlanChangesFinding", {
    description: "A plan that differs from main beyond its status cells and new rows, or that every plan holds"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    planChangesSentence: schema.match({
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
  }))
)

export type PlanChangesFinding = typeof PlanChangesFinding.Type
export declare namespace PlanChangesFinding {
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"RowChanged"`.
   *
   * @category models
   */
  export type RowChanged = Extract<PlanChangesFinding, { readonly _tag: "RowChanged" }>
  /**
   * The wire representation of the `RowChanged` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace RowChanged {
    /**
     * The `RowChanged` case of `PlanChangesFinding` in its serialized form, with `file`, `line`, `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RowChanged"
      readonly file: string
      readonly line: number
      readonly key: string
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"RowRemoved"`.
   *
   * @category models
   */
  export type RowRemoved = Extract<PlanChangesFinding, { readonly _tag: "RowRemoved" }>
  /**
   * The wire representation of the `RowRemoved` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace RowRemoved {
    /**
     * The `RowRemoved` case of `PlanChangesFinding` in its serialized form, with `file`, `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "RowRemoved"
      readonly file: string
      readonly key: string
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"TableRemoved"`.
   *
   * @category models
   */
  export type TableRemoved = Extract<PlanChangesFinding, { readonly _tag: "TableRemoved" }>
  /**
   * The wire representation of the `TableRemoved` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TableRemoved {
    /**
     * The `TableRemoved` case of `PlanChangesFinding` in its serialized form, with `file`, `heading`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TableRemoved"
      readonly file: string
      readonly heading: string
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"TableAdded"`.
   *
   * @category models
   */
  export type TableAdded = Extract<PlanChangesFinding, { readonly _tag: "TableAdded" }>
  /**
   * The wire representation of the `TableAdded` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TableAdded {
    /**
     * The `TableAdded` case of `PlanChangesFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TableAdded"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"ProseAdded"`.
   *
   * @category models
   */
  export type ProseAdded = Extract<PlanChangesFinding, { readonly _tag: "ProseAdded" }>
  /**
   * The wire representation of the `ProseAdded` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ProseAdded {
    /**
     * The `ProseAdded` case of `PlanChangesFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ProseAdded"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"ProseRemoved"`.
   *
   * @category models
   */
  export type ProseRemoved = Extract<PlanChangesFinding, { readonly _tag: "ProseRemoved" }>
  /**
   * The wire representation of the `ProseRemoved` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ProseRemoved {
    /**
     * The `ProseRemoved` case of `PlanChangesFinding` in its serialized form, with `file`, `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ProseRemoved"
      readonly file: string
      readonly text: string
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"Uncompared"`. Read the decoded payload from `problem`.
   *
   * @category models
   */
  export type Uncompared = Extract<PlanChangesFinding, { readonly _tag: "Uncompared" }>
  /**
   * The wire representation of the `Uncompared` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Uncompared {
    /**
     * The `Uncompared` case of `PlanChangesFinding` in its serialized form, with `problem`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Uncompared"
      readonly problem: string
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"NotCompared"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type NotCompared = Extract<PlanChangesFinding, { readonly _tag: "NotCompared" }>
  /**
   * The wire representation of the `NotCompared` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotCompared {
    /**
     * The `NotCompared` case of `PlanChangesFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotCompared"
      readonly why: string
    }
  }
  /**
   * Narrows `PlanChangesFinding` to records whose `_tag` is `"Held"`. Read the decoded payload from `plans`.
   *
   * @category models
   */
  export type Held = Extract<PlanChangesFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `PlanChangesFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `PlanChangesFinding` in its serialized form, with `plans`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly plans: number
    }
  }
  /**
   * The encoded form accepted by the `PlanChangesFinding` schema.
   *
   * @category models
   */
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
  const tables = A.fromIterable(planTables({ text, first: 1 }))
  function* prose(): Generator<Row> {
    const lines = Str.split("\n")(text)
    let table = 0
    for (let at = 0; at < lines.length; at++) {
      const next = tables[table]
      if (next?.line === at + 1) {
        at += next.rows.length + 1
        table++
        continue
      }
      const here = lines[at] ?? ""
      if (!Str.isEmpty(Str.trim(here))) yield { line: at + 1, cells: [here] }
    }
  }
  return { tables, prose: A.fromIterable(prose()) }
}

/** A table's heading as one text, by which a table on main is found in the plan as it is now. */
const headingOf = (table: Table): string => `| ${A.join(table.heading, " | ")} |`

/** A row's first cell, by which a row on main is found in the plan as it is now. */
const keyOf = (row: Row): string =>
  pipe(
    A.head(row.cells),
    O.getOrElse(() => "")
  )

/**
 * Numbered rows of the first steps table, retaining every row with the same number.
 *
 * @category getters
 */
export const planSteps = (body: {
  readonly text: string
  readonly first: number
}): Readonly<Record<string, readonly [number, ...ReadonlyArray<number>]>> => {
  const steps = Iterable.findFirst(
    planTables(body),
    (table) => O.isSome(table.status) && /^(?:#|step)$/i.test(table.heading[0] ?? "")
  )
  return steps.pipe(
    O.map((table) =>
      R.map(
        A.groupBy(
          A.getSomes(
            A.map(table.rows, (row) =>
              O.map(O.fromUndefinedOr(/^(0|[1-9]\d*)(?:$|[.:](?:\s|$))/.exec(keyOf(row))?.[1]), (number) => ({
                number,
                line: row.line
              }))
            )
          ),
          ({ number }) => number
        ),
        (rows) => A.map(rows, ({ line }) => line)
      )
    ),
    O.getOrElse(() => ({}))
  )
}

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
    now.pipe(
      HashMap.get(id),
      O.match({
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
  const [left, added] = A.mapAccum(input.after, counted, (left, row) => {
    const text = textOf(row)
    return left.pipe(
      HashMap.get(text),
      O.exists((count) => count > 0)
    )
      ? [HashMap.modify(left, text, Num.decrement), O.none<PlanChangesFinding>()]
      : [left, O.some(PlanChangesFinding.cases.ProseAdded.make({ file: input.file, line: row.line }))]
  })
  const gone = A.flatMap(
    left.pipe(
      HashMap.toEntries,
      A.filter(([, count]) => count > 0)
    ),
    ([text, count]) => A.makeBy(count, () => PlanChangesFinding.cases.ProseRemoved.make({ file: input.file, text }))
  )
  return A.appendAll(A.getSomes(added), gone)
}

/**
 * One plan as `main` holds it against the plan now: each of main's tables still there under the same heading, each of
 * its rows still there under the same first cell and unchanged but in its status cell, no table added, and main's
 * prose, no more and no less. Rows may be added to a table.
 *
 * @category getters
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
    now.pipe(
      HashMap.get(id),
      O.match({
        onNone: () => [PlanChangesFinding.cases.TableRemoved.make({ file: input.file, heading: headingOf(table) })],
        onSome: (kept) => rowsAgainst({ file: input.file, before: table, after: kept })
      })
    )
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

/** One markdown link: its words and the path it names, before a `#` fragment. */
const linkSource = String.raw`\[([^\]\n]*)\]\(([^)\s]+)\)`
const freshLinkPattern = (): RegExp => new RegExp(linkSource, "g")

/** A link target resolved from the document that holds it. An address outside the repository is none. */
const linkedPath: {
  (target: string): (file: string) => O.Option<string>
  (file: string, target: string): O.Option<string>
} = dual(2, (file: string, target: string): O.Option<string> => {
  if (Str.startsWith("http://")(target) || Str.startsWith("https://")(target) || Str.startsWith("mailto:")(target))
    return O.none()
  const bare = A.head(Str.split("#")(target)).pipe(O.getOrElse(() => target))
  const fromRoot = Str.startsWith("/")(bare)
  const parts = A.appendAll(fromRoot ? A.empty<string>() : A.dropRight(Str.split("/")(file), 1), Str.split("/")(bare))
  const stack = A.reduce(parts, A.empty<string>(), (acc, part) =>
    Str.isEmpty(part) || part === "." ? acc : part === ".." ? A.dropRight(acc, 1) : A.append(acc, part)
  )
  return O.some(A.join(stack, "/"))
})

/** The repository paths a document's links name. */
const linkPaths: {
  (text: string): (file: string) => ReadonlyArray<string>
  (file: string, text: string): ReadonlyArray<string>
} = dual(2, (file: string, text: string): ReadonlyArray<string> =>
  A.filterMap(
    A.fromIterable(Str.matchAll(freshLinkPattern())(text)),
    Filter.fromPredicateOption((found) => linkedPath(file, found[2] ?? ""))
  )
)

/** One link read as its words when the file it names is in `missing`, and left as written otherwise. */
const linkAsWritten = (input: {
  readonly file: string
  readonly missing: HashSet.HashSet<string>
  readonly found: RegExpMatchArray
}): string => {
  const whole = input.found[0]
  const label = input.found[1] ?? ""
  const target = input.found[2] ?? ""
  return O.match(linkedPath(input.file, target), {
    onNone: () => whole,
    onSome: (path) => (HashSet.has(input.missing, path) ? label : whole)
  })
}

/**
 * The document with each link whose target is not in the tree read as its words. A link that is still there stays,
 * so taking one out is the only change the comparison then ignores.
 */
const withoutMissingLinks = (input: {
  readonly file: string
  readonly text: string
  readonly missing: HashSet.HashSet<string>
}): string => {
  const written = A.reduce(
    A.fromIterable(Str.matchAll(freshLinkPattern())(input.text)),
    { at: 0, text: "" },
    (acc, found) => {
      const start = found.index ?? acc.at
      const whole = found[0]
      const before = Str.slice(input.text, acc.at, start)
      const words = linkAsWritten({ file: input.file, missing: input.missing, found })
      return { at: start + Str.length(whole), text: `${acc.text}${before}${words}` }
    }
  )
  return `${written.text}${Str.slice(input.text, written.at)}`
}

/**
 * Every plan main holds that this branch changes, against main (where the branch left it, `AgainstMain.task.ts`).
 *
 * @category programs
 */
export const planChanges = Effect.fn("PlanChanges.check")(function* (): Effect.fn.Return<
  ReadonlyArray<PlanChangesFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const found = yield* againstMain()
  if (MainBase.guards.Uncompared(found)) return [PlanChangesFinding.cases.Uncompared.make({ problem: found.problem })]
  if (MainBase.guards.NotCompared(found)) return [PlanChangesFinding.cases.NotCompared.make({ why: found.why })]
  const { base, changed } = found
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
      const shown = yield* repo.run("git", ["show", `${base}:${plan}`])
      const path = repo.join(repo.root, plan)
      if (shown.code !== 0 || !(yield* repo.exists(path))) return O.none()
      const after = yield* repo.text(path)
      const gone = yield* Effect.filter(
        A.dedupe(A.appendAll(linkPaths(plan, shown.stdout), linkPaths(plan, after))),
        (one) => Effect.map(repo.exists(repo.join(repo.root, one)), (there) => !there),
        { concurrency: 1 }
      )
      const missing = HashSet.fromIterable(gone)
      return O.some(
        planAgainstMain({
          file: plan,
          before: withoutMissingLinks({ file: plan, text: shown.stdout, missing }),
          after: withoutMissingLinks({ file: plan, text: after, missing })
        })
      )
    }),
    { concurrency: 1 }
  )
  const compared = A.getSomes(read)
  const findings = A.flatten(compared)
  return A.isReadonlyArrayNonEmpty(findings)
    ? findings
    : A.of<PlanChangesFinding>(PlanChangesFinding.cases.Held.make({ plans: A.length(compared) }))
})
