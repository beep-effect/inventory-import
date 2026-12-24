/**
 * The four laws on comments, each over every code file git would commit but what the shapes laws leave out and the
 * kit's hashed files, tests included (`ListedSpec`). None of the four keeps a ledger, so any place fails them:
 *
 * **Details**
 *
 * - `provenance:check`: no comment, line, block or doc block, carries a date, a person's name, a goal's path or name, a
 *   plan step or a pull request number. Who and when live in the decision and in git; the why stays in the comment.
 *   One place a line.
 * - `comment-paths:check`: no comment names a repository path. Code is named in backticks, or linked with
 *   a symbol such as {@link ListedSpec}, which the checker resolves. One place a path.
 * - `decision-pointers:check`: a comment line that is `decision: <slug>` and nothing else names one file of a
 *   `decisions/` folder, `<date>-<slug>.md`, and that decision's `governs:` list names the file, or the declaration
 *   the pointer sits in or stands above, as `file#name`; each entry of a `governs:` list names a file there is, and a
 *   declaration it makes. A frozen log's entry has no file, so no pointer names one. A pointer written inside a
 *   sentence is refused too: it is a line of its own, which the law can check.
 * - `hazards:check`: a hazard in a function's body is a line `// hazard: <what can go wrong>`; on a declaration it is
 *   the **Gotchas** section of its doc block. Another spelling of the mark, or the mark outside a body, is refused.
 *   Its safe fix writes a line comment in a body whose mark is the word `hazard`, in any case or separator, in the one
 *   spelling (`hazardRewrites`); another word, a block and a mark outside a body are a person's to word.
 *
 * A prose `//` comment stays legal: no law judges prose. What each reads, and what it passes, is in the header of
 * `commentsCode.ts`. A law with no ledger reads none, so no branch can write one back in.
 *
 * decision: a-comment-carries-no-provenance-but-one-checked-pointer
 * decision: no-path-in-a-comment-code-is-named-or-linked
 * decision: a-decision-a-pointer-names-lists-what-it-governs
 * decision: a-hazard-is-marked-in-a-body-and-is-gotchas-on-a-declaration
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { baseName, isDecisionFile, isNamed, slugOfFile } from "../Decisions/Decisions.rules.ts"
import type { RewriteDraft } from "../Fix/Fix.schema.ts"
import { GovernsLine, governsLines } from "./Comments.schema.ts"
import { shapesLeftOut } from "./Shapes.check.ts"
import { foundIn } from "./internal/budget.ts"
import {
  declarationAt,
  declaredNames,
  hazardOffsets,
  hazardRewrites,
  inlinePointerOffsets,
  pathOffsets,
  pointersIn,
  provenanceOffsets
} from "./internal/commentsCode.ts"
import type { Ledger } from "./internal/ledger.ts"
import { ledgerOnMain, ledgerPartsIn, writeLedger } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import {
  ListedFinding,
  committedFiles,
  listedFiles,
  listedLawOf,
  listedSentence,
  listPresentFiles,
  readListed
} from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"
import { parsedAs } from "./internal/tryCode.ts"

/** The standard the four laws hold, from the root: every sentence points to it. */
const standard = 'docs/building.md, "Comments and documentation"'

/**
 * What none of the comment laws reads, from the root, each folder with its closing slash.
 *
 * @category constants
 */
export const commentsLeftOut: ReadonlyArray<string> = shapesLeftOut

/**
 * The provenance law, given the names of the goals there are.
 *
 * @category constructors
 */
export const provenanceSpec = (goals: ReadonlyArray<string>): ListedSpec => ({
  check: "provenance:check",
  rule: "every comment is free of dates, people's names, goals' paths and names, plan steps and pull request numbers",
  instead: `a comment carries where its rule came from (a date, a person's name, a goal's path or name, a plan step or a pull request number): keep the why and drop the who and when, which the decision and git hold; where a decision explains the line, write a line of its own, decision: <slug>, naming a file of a decisions/ folder; see ${standard}`,
  ledger: O.none(),
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<number> =>
    provenanceOffsets({ comments: read.comments, goals })
  ),
  exceptions: []
})

/**
 * The paths law.
 *
 * @category constants
 */
export const commentPathsSpec: ListedSpec = {
  check: "comment-paths:check",
  rule: "every comment names code by its identifier, never by a repository path",
  instead: `a comment names a repository path: name the code in backticks by its identifier (\`readLedger\`), or link it in a doc block with @see {@link readLedger}, which the checker resolves; a document is named by its title; see ${standard}`,
  ledger: O.none(),
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (_program: Node, read: ListedSource): ReadonlyArray<number> => pathOffsets(read.comments)),
  exceptions: []
}

/**
 * The hazard law.
 *
 * @category constants
 */
export const hazardsSpec: ListedSpec = {
  check: "hazards:check",
  rule: "every hazard is a line // hazard: in a function's body, or the Gotchas section of a declaration's doc block",
  instead: `a hazard marked in another form: inside a function's body write a line comment of its own, // hazard: <what can go wrong>, in that spelling; on a declaration, or in a doc block, write it in the **Gotchas** section of the declaration's doc block; see ${standard}`,
  ledger: O.none(),
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    hazardOffsets({ program, comments: read.comments })
  ),
  fix: dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    hazardRewrites({ program, comments: read.comments })
  ),
  exceptions: []
}

/**
 * A decision file a pointer may name: its path from the root, its slug, and its `governs:` list as written.
 *
 * @category models
 */
export interface DecisionAt {
  readonly file: string
  readonly slug: string
  readonly governs: ReadonlyArray<{ readonly line: number; readonly written: string }>
}

/** Whether the `governs:` list of `decision` lists the pointer at `at` in `file`. */
const lists = (input: {
  readonly decision: DecisionAt
  readonly file: string
  readonly program: Node
  readonly at: number
}): boolean =>
  A.some(input.decision.governs, ({ written }) =>
    O.exists(GovernsLine.decodeOption(written), (entry) =>
      entry.file === input.file
        ? O.match(entry.declaration, {
            onNone: () => true,
            onSome: (name) => A.contains(declarationAt({ program: input.program, at: input.at }), name)
          })
        : false
    )
  )

/**
 * The pointer law, given every decision file there is.
 *
 * @category constructors
 */
export const decisionPointersSpec = (decisions: ReadonlyArray<DecisionAt>): ListedSpec => ({
  check: "decision-pointers:check",
  rule: "every decision pointer names one decision file, whose governs list names the file or the declaration",
  instead: `a decision pointer that does not hold: a pointer is a line of its own, decision: <slug>, which names one file of a decisions/ folder, <date>-<slug>.md (a frozen DECISIONS.md entry has no file, so give it one with bun run beep decisions move), and that decision's frontmatter lists what it governs, one line a file or a declaration, governs: then  - <file> or  - <file>#<name>; fix the slug, or add this file or its declaration to the list; see ${standard}`,
  ledger: O.none(),
  leftOut: commentsLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    A.appendAll(
      inlinePointerOffsets(read.comments),
      A.filterMap(
        pointersIn(read.comments),
        Filter.fromPredicateOption((pointer) => {
          const named = A.filter(
            decisions,
            (decision) => decision.slug === pointer.slug || baseName(decision.file) === `${pointer.slug}.md`
          )
          return O.match(A.head(named), {
            onNone: () => O.some(pointer.at),
            onSome: (decision) =>
              A.length(named) === 1 && lists({ decision, file: read.file, program, at: pointer.at })
                ? O.none()
                : O.some(pointer.at)
          })
        })
      )
    )
  ),
  exceptions: []
})

/**
 * The names of the goals there are: each folder of `goals/` that holds a file git would commit.
 *
 * @category programs
 */
export const goalNames = Effect.fn("Comments.goalNames")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const listed = yield* committedFiles((file) => Str.startsWith("goals/")(file))
  return Result.match(listed, {
    onFailure: () => A.empty<string>(),
    onSuccess: (files) =>
      A.dedupe(
        A.filterMap(
          files,
          Filter.fromPredicateOption((file) => {
            const parts = Str.split("/")(file)
            return A.length(parts) > 2 ? A.get(parts, 1) : O.none()
          })
        )
      )
  })
})

/**
 * Every decision file git would commit, `<date>-<slug>.md` in a `decisions/` folder, with its slug and its
 * `governs:` list.
 *
 * @category programs
 */
export const decisionFiles = Effect.fn("Comments.decisionFiles")(function* (): Effect.fn.Return<
  ReadonlyArray<DecisionAt>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const listed = yield* committedFiles((file) => isDecisionFile(file) && isNamed(file))
  const files = Result.getOrElse(listed, () => A.empty<string>())
  return yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) => ({
        file,
        slug: slugOfFile(file),
        governs: governsLines(text)
      })),
    { concurrency: 16 }
  )
})

const governedPathExists = ({
  entry,
  files
}: {
  readonly entry: GovernsLine
  readonly files: HashSet.HashSet<string>
}): boolean => {
  if (HashSet.has(files, entry.file)) return true
  if (O.isSome(entry.declaration)) return false
  const folder = Str.endsWith("/")(entry.file) ? entry.file : `${entry.file}/`
  return HashSet.some(files, Str.startsWith(folder))
}

/** What one `governs:` entry says against the tree: nothing when it holds, else why it does not. */
const entryProblem = Effect.fn("Comments.entryProblem")(function* (input: {
  readonly decision: DecisionAt
  readonly files: HashSet.HashSet<string>
  readonly line: number
  readonly written: string
}): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const place = `${input.decision.file}:${input.line}`
  const decoded = GovernsLine.decodeOption(input.written)
  if (O.isNone(decoded))
    return O.some(`${place}  governs ${input.written}, which is no file: write <file> or <file>#<name>`)
  const entry = decoded.value
  if (!governedPathExists({ entry, files: input.files })) {
    return O.some(`${place}  governs ${entry.file}, which is not there: name the file it governs now, from the root`)
  }
  if (O.isNone(entry.declaration)) return O.none()
  const name = entry.declaration.value
  const source = yield* repo.text(repo.join(repo.root, entry.file))
  const declared = O.match(parsedAs({ file: entry.file, source }).program, {
    onNone: () => A.empty<string>(),
    onSome: declaredNames
  })
  return A.contains(declared, name)
    ? O.none()
    : O.some(`${place}  governs ${entry.file}#${name}, which that file does not declare: name what it declares now`)
})

/**
 * What every decision's `governs:` list says against the tree: an entry for a file that is not there, or a
 * declaration its file does not make.
 *
 * @category programs
 */
export const governsProblems = Effect.fn("Comments.governsProblems")(function* (
  decisions: ReadonlyArray<DecisionAt>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  // A generated file on disk cannot make a decision valid in a clean checkout.
  const listed = yield* listPresentFiles({ keep: Str.isNonEmpty, concurrency: 16 })
  if (Result.isFailure(listed)) return yield* RepoError.make({ path: "git", message: listed.failure })
  const files = HashSet.fromIterable(listed.success)
  const found = yield* Effect.forEach(
    A.flatMap(decisions, (decision) => A.map(decision.governs, (entry) => ({ decision, ...entry }))),
    (entry) => entryProblem({ ...entry, files }),
    { concurrency: 16 }
  )
  return A.getSomes(found)
})

/**
 * `laws provenance`: what `provenanceSpec` asks, over every code file git would commit.
 *
 * @category programs
 */
export const provenance = Effect.fn("Comments.provenance")(function* (): Effect.fn.Return<
  ReadonlyArray<ListedFinding>,
  RepoError,
  Repo
> {
  const goals = yield* goalNames()
  return yield* listedLawOf({ spec: provenanceSpec(goals), only: [] })
})

/**
 * `laws comment-paths`: what `commentPathsSpec` asks, over every code file git would commit.
 *
 * @category programs
 */
export const commentPaths = listedLawOf({ spec: commentPathsSpec, only: [] })

/**
 * `laws hazards`: what `hazardsSpec` asks, over every code file git would commit.
 *
 * @category programs
 */
export const hazards = listedLawOf({ spec: hazardsSpec, only: [] })

/**
 * `laws decision-pointers`: what `decisionPointersSpec` asks, over every code file git would commit, and every
 * decision's `governs:` list against the tree.
 *
 * @category programs
 */
export const decisionPointers = Effect.fn("Comments.decisionPointers")(function* (): Effect.fn.Return<
  ReadonlyArray<ListedFinding>,
  RepoError,
  Repo
> {
  const decisions = yield* decisionFiles()
  const found = yield* listedLawOf({ spec: decisionPointersSpec(decisions), only: [] })
  const governs = yield* governsProblems(decisions)
  if (A.isReadonlyArrayEmpty(governs)) return found
  const rest = A.filter(
    found,
    (finding) =>
      !ListedFinding.guards.Clean(finding) &&
      !ListedFinding.guards.Broken(finding) &&
      !ListedFinding.guards.Unheld(finding)
  )
  return A.prepend(
    A.appendAll(
      rest,
      A.map(governs, (said) => ListedFinding.cases.Ledger.make({ said }))
    ),
    ListedFinding.cases.Broken.make({})
  )
})

/**
 * The lines `laws provenance` prints.
 *
 * @category formatting
 */
export const provenanceSentence = listedSentence(provenanceSpec([]))

/**
 * The lines `laws comment-paths` prints.
 *
 * @category formatting
 */
export const commentPathsSentence = listedSentence(commentPathsSpec)

/**
 * The lines `laws hazards` prints.
 *
 * @category formatting
 */
export const hazardsSentence = listedSentence(hazardsSpec)

/**
 * The lines `laws decision-pointers` prints.
 *
 * @category formatting
 */
export const decisionPointersSentence = listedSentence(decisionPointersSpec([]))

/**
 * What writing a law's opening ledger did.
 *
 * **Details**
 *
 * It wrote the ledger, found main holding it, or could not list the
 * files.
 *
 * @see {@link LedgerWritten.Encoded} for the fields a caller supplies for each outcome.
 * @category models
 */
export const LedgerWritten = S.TaggedUnion({
  Wrote: {
    check: S.String.pipe(S.annotateKey({ description: "The law, as its root script is named" })),
    ledger: S.String.pipe(S.annotateKey({ description: "The ledger's file, from the root of its package" })),
    files: S.Int.pipe(S.annotateKey({ description: "How many files it lists" })),
    places: S.Int.pipe(S.annotateKey({ description: "How many places they hold together" }))
  },
  Written: {
    check: S.String.pipe(S.annotateKey({ description: "The law, as its root script is named" })),
    ledger: S.String.pipe(S.annotateKey({ description: "The ledger's file, from the root of its package" }))
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git or the ledger said, so nothing was written" }))
  }
}).pipe(
  $I.annotate("LedgerWritten", { description: "What writing a law's opening ledger did." }),
  withStatics((schema) => ({
    /**
     * The line each answer of an opening-ledger write prints.
     *
     * @category rendering
     */
    ledgerWrittenSentence: schema.match({
      Wrote: ({ check, ledger, files, places }) =>
        out(`${check}  wrote ${ledger} in each package: ${places} places in ${files} files, which may only fall now`),
      Written: ({ check, ledger }) =>
        out(`${check}  ${ledger} is on main already, and only falls: lower a number by hand to what its file holds`),
      Unlisted: ({ why }) => err(`nothing was written: ${why}`)
    })
  }))
)

export type LedgerWritten = typeof LedgerWritten.Type

export declare namespace LedgerWritten {
  /**
   * The encoded form accepted by the `LedgerWritten` schema.
   *
   * @see {@link LedgerWritten} for the schema that reads the outcome and validates its counts.
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Wrote"
        readonly check: string
        readonly ledger: string
        readonly files: number
        readonly places: number
      }
    | { readonly _tag: "Written"; readonly check: string; readonly ledger: string }
    | { readonly _tag: "Unlisted"; readonly why: string }
}

/**
 * One law's ledger written from the places its law finds in every file it reads, over what the tree holds of it. Until
 * main holds a part of it the ledger is the branch's own, so it is written again on each run: a branch that merges
 * main takes main's new places in, and drops a file that moved. Once main holds any part, an empty one too, it is
 * written and only falls: a law with no place today keeps its root part as `{}`, so main holds it at nothing and a
 * later change cannot write a place into it.
 *
 * @category programs
 */
export const firstLedger = Effect.fn("Comments.firstLedger")(function* (
  spec: ListedSpec
): Effect.fn.Return<LedgerWritten, RepoError, Repo> {
  const repo = yield* Repo
  const shard = O.getOrElse(spec.ledger, () => "")
  const here = yield* ledgerPartsIn({ root: repo.root, shard })
  if (Result.isFailure(here)) return LedgerWritten.cases.Unlisted.make({ why: here.failure })
  const onMain = yield* ledgerOnMain(shard)
  if (onMain) {
    return LedgerWritten.cases.Written.make({ check: spec.check, ledger: shard })
  }
  const listed = yield* listedFiles(spec)
  if (Result.isFailure(listed)) return LedgerWritten.cases.Unlisted.make({ why: listed.failure })
  const counted = yield* Effect.forEach(
    listed.success,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) => {
        const read = readListed({ file, source }, spec.offsets)
        return { file, places: A.length(foundIn(read)) }
      }),
    { concurrency: 16 }
  )
  const ledger: Ledger = R.fromEntries(
    A.filterMap(
      counted,
      Filter.fromPredicateOption(({ file, places }) =>
        places > 0 ? O.some<readonly [string, number]>([file, places]) : O.none()
      )
    )
  )
  yield* writeLedger({ shard, ledger })
  return LedgerWritten.cases.Wrote.make({
    check: spec.check,
    ledger: shard,
    files: R.size(ledger),
    places: R.reduce(ledger, 0, Num.sum)
  })
})
