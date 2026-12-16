/**
 * The part of `docs check` that freezes a decision once `main` holds it as answered: on a branch, its body and the
 * values of its frontmatter stay as `main` has them. Every file of a `decisions/` folder is held, the root's, an
 * exploration's and a goal's. A change of mind is a new decision whose `supersedes:` names the old one, and each
 * refusal says how.
 *
 * **Details**
 *
 * Four edits pass. A key `main` lacks may be added unless it records the choice. `governs:` may change, be added or be taken away (`UnfrozenKey`):
 * it says where the code cites the decision, which moves with the code, not what was decided. A link's destination may
 * change, its text and every other character of the body kept: the Markdown reader (`writtenLinks`) finds each link's
 * destination in both texts, takes it out of its line, and what is left must be the same. And the marks
 * `decisions supersede` writes: entries added to `superseded_by:` (none taken away), and `state:` from `answered` to
 * `superseded` when an entry of `superseded_by:` names the whole decision. That the marks answer a real `supersedes:`
 * is the decisions check's (`decisions`).
 *
 * Held: a decision `main` holds as `answered` or `superseded` (a superseded one was answered first). One `main` holds
 * as `open` may be answered, and a decision `main` does not hold comes in whole. A missing decision must match exactly one new file under the same rules,
 * and the new file must belong to that decision alone.
 *
 * Compared with `main`, not with a hash as the frozen logs are, and on a branch of Markdown alone too, which the plan
 * law leaves, since every change to a decision is Markdown: the base and the files changed are `againstMain`'s, the
 * plan law's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { MainBase } from "../Docs/AgainstMain.schema.ts"
import { againstMain } from "../Docs/AgainstMain.task.ts"
import { bodyOf, frontmatterOf } from "../Docs/Corpus.rules.ts"
import { Frontmatter } from "../Docs/Corpus.schema.ts"
import { writtenLinks } from "../Docs/Markdown.rules.ts"
import { inventory } from "./Decisions.check.ts"
import { isDecisionFile } from "./Decisions.rules.ts"
import { ChoiceKey, DecisionState, FreezeFinding, LinkKey, MaskedBody, UnfrozenKey } from "./Decisions.schema.ts"
import { entryOf, idOf, referencesOf, stateOf } from "./Supersession.rules.ts"

type DecisionRead = Data.TaggedEnum<{
  readonly Skipped: {}
  readonly Added: { readonly file: string; readonly after: string }
  readonly Missing: { readonly file: string; readonly before: string }
  readonly Compared: { readonly heldAnswer: boolean; readonly findings: ReadonlyArray<FreezeFinding> }
}>
const DecisionRead = Data.taggedEnum<DecisionRead>()

/** How a frozen decision is changed instead, said after every refusal: put back as it was where the branch left main. */
const instead = (input: { readonly file: string; readonly base: string }): string => {
  const { file, base } = input
  return (
    "    A decision is frozen once answered (explorations/knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md).\n" +
    `    Put it back as it was where this branch left main (git restore --source ${base} -- ${file}; then\n` +
    "    `bun run beep decisions supersede` writes again the marks this branch's decisions call for), and write the\n" +
    "    change of mind as a new decision whose frontmatter names this one, whole or one part of it:\n" +
    "      supersedes:\n" +
    `        - "${idOf(file)}"\n` +
    `        - "${idOf(file)}#<the part, in your words>"\n` +
    "    then run `bun run beep decisions supersede <new file>`, which marks this one. In a frozen decision a link's target\n" +
    "    may be repaired, a new key declared by the Decision schema outside the five who-chose fields and confirms: may be added and governs: may follow the code; nothing else changes."
  )
}

const refused = (input: { readonly said: string; readonly file: string; readonly base: string }): Line =>
  err(`docs:check FAIL  ${input.said}\n${instead(input)}`)

/** A line as a refusal quotes it: at most 80 characters. */
const quoted = (text: string): string => (Str.length(text) > 80 ? `${Str.slice(0, 77)(text)}...` : text)

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const freezeSentence: (finding: FreezeFinding) => Line = FreezeFinding.match({
  BodyChanged: ({ file, base, line, text }) =>
    refused({
      file,
      base,
      said: Str.isEmpty(Str.trim(text))
        ? `${file}:${line} changes a decision main holds as answered: a blank line here was added or taken away.`
        : `${file}:${line} changes a decision main holds as answered: '${quoted(text)}'.`
    }),
  ConfirmationAdded: ({ file, line }) =>
    err(
      `docs:check FAIL  ${file}:${line}: write confirms: in a new answered decision, for example confirms: ["decisions/2026-12-01-a-choice"]. Restore this frozen file.`
    ),
  ChoiceAdded: ({ file, line, key }) =>
    err(
      `docs:check FAIL  ${file}:${line}: remove ${key}:; no old decision is given the who-chose fields; it reads unknown (2026-12-03-no-old-decision-is-given-the-who-chose-fields.md).`
    ),
  ValueChanged: ({ file, base, line, key }) =>
    refused({ file, base, said: `${file}:${line} changes '${key}:', a value of a decision main holds as answered.` }),
  FrontmatterLost: ({ file, base }) =>
    refused({
      file,
      base,
      said: `${file}'s frontmatter no longer reads as a YAML mapping, and main holds it as answered.`
    }),
  Removed: ({ file, base, matches }) =>
    refused({
      file,
      base,
      said: A.isReadonlyArrayEmpty(matches)
        ? `${file} is gone, and main holds it as answered. A move requires one matching new file; a rename may not change the decision.`
        : `${file} is gone and its rename is ambiguous. Each missing decision needs its own single new path. Matching paths: ${A.join(matches, ", ")}.`
    }),
  Uncompared: ({ problem }) => err(`docs:check FAIL  the decisions could not be compared with main: ${problem}`),
  NotCompared: ({ why }) => out(`docs:check OK  the decisions were not compared with main: ${why}`),
  Held: ({ decisions }) =>
    out(
      `docs:check OK  the ${decisions} decisions main holds as answered that this branch changes keep their words and values, but for repaired link targets, new keys, governs: and the marks of decisions supersede`
    )
})

/** A frontmatter as YAML reads it, when it is a mapping. */
const mappingOf = (text: string): O.Option<Frontmatter.Mapping> => {
  const frontmatter = frontmatterOf(text)
  return Frontmatter.guards.Mapping(frontmatter) ? O.some(frontmatter) : O.none()
}

/**
 * Where a link's destination is written apart from its text, in its line at or after `from`: the first place an
 * inline link's `](` (or `](<`) or a definition's `]:` (or `]: <`) opens. None otherwise, so the line is compared
 * whole: an autolink's destination is the text a reader sees, a destination on a line of its own is not found, and
 * one written with an escape the reader undid is not either.
 */
const destinationIn = (input: {
  readonly line: string
  readonly destination: string
  readonly from: number
}): O.Option<number> => {
  const places = A.unfold(input.from, (at) =>
    O.map(Str.indexOf(input.destination)(Str.slice(at)(input.line)), (found) => [at + found, at + found + 1] as const)
  )
  const opened = A.findFirst(places, (at) => {
    const before = Str.slice(0, at)(input.line)
    return /\]\([ \t]*<?$/.test(before) || /\]:[ \t]*<?$/.test(before)
  })
  return opened
}

/** A mark put where a destination was. */
const mark = "\u0000"

/**
 * A document's body as lines, with the destination of each link its body writes apart from its text replaced by one
 * mark: two bodies that differ only in where their links lead read the same. Blank lines at its end are dropped, so a
 * final newline an editor adds or takes away is no change.
 */
const maskedBody = (text: string): MaskedBody => {
  const body = bodyOf(text)
  const lines = Str.split(/\r?\n/)(body.text)
  const masked = A.reduce(writtenLinks(body), { lines, from: R.empty<string, number>() }, (sofar, link) => {
    const index = link.line - body.first
    const key = `${index}`
    const from = pipe(
      R.get(sofar.from, key),
      O.getOrElse(() => 0)
    )
    const replaced = O.flatMap(A.get(sofar.lines, index), (line) =>
      Str.isEmpty(link.destination)
        ? O.none()
        : O.map(destinationIn({ line, destination: link.destination, from }), (at) => ({
            line: `${Str.slice(0, at)(line)}${mark}${Str.slice(at + Str.length(link.destination))(line)}`,
            next: at + 1
          }))
    )
    return O.match(replaced, {
      onNone: () => sofar,
      onSome: ({ line, next }) => ({
        lines: pipe(
          A.replace(sofar.lines, index, line),
          O.getOrElse(() => sofar.lines)
        ),
        from: R.set(sofar.from, key, next)
      })
    })
  })
  return MaskedBody.make({ first: body.first, lines: masked.lines })
}

/** A body's lines without the blank lines at its end: a final newline an editor adds or takes away is no change. */
const trimmed = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.reverse(A.dropWhile(A.reverse(lines), (line) => Str.isEmpty(Str.trim(line))))

/** The entries of `superseded_by:` in a frontmatter, as written; none when it has none or they do not read. */
const marksOf = (fields: { readonly [key: string]: unknown }): ReadonlyArray<string> =>
  Result.match(referencesOf({ fields, key: "superseded_by" }), {
    onFailure: () => A.empty<string>(),
    onSuccess: A.map(entryOf)
  })

/** Whether one of the entries of `superseded_by:` names the whole decision. */
const markedWhole = (fields: { readonly [key: string]: unknown }): boolean =>
  Result.match(referencesOf({ fields, key: "superseded_by" }), {
    onFailure: () => false,
    onSuccess: A.some((reference) => O.isNone(reference.part))
  })

/** A decision's frontmatter as main holds it and as the branch has it. */
interface MainAndBranch {
  readonly before: Frontmatter.Mapping
  readonly after: Frontmatter.Mapping
}

/** Whether the branch's `superseded_by:` keeps every entry of main's. */
const marksKept = ({ before, after }: MainAndBranch): boolean => {
  const kept = HashSet.fromIterable(marksOf(after.fields))
  return A.every(marksOf(before.fields), (entry) => HashSet.has(kept, entry))
}

/** Whether main holds the decision as answered and the branch marks it superseded. */
const answeredThenSuperseded = ({ before, after }: MainAndBranch): boolean =>
  O.exists(stateOf(before.fields), DecisionState.is.answered) &&
  O.exists(stateOf(after.fields), DecisionState.is.superseded)

/**
 * Whether a value of main's still stands on the branch, was changed only as `decisions supersede` changes it, or is
 * one the freeze leaves free (`governs:`).
 */
const stands = (input: {
  readonly key: string
  readonly before: Frontmatter.Mapping
  readonly after: Frontmatter.Mapping
}): boolean => {
  const { key, before, after } = input
  const was = R.get(before.fields, key)
  const now = R.get(after.fields, key)
  if (UnfrozenKey.is.governs(key)) return true
  if (LinkKey.is.superseded_by(key)) return O.isSome(now) && marksKept({ before, after })
  if (key === "state" && answeredThenSuperseded({ before, after })) return markedWhole(after.fields)
  return O.isSome(was) && O.contains(now, was.value)
}

/** Whether `main` holds a decision as answered: its state is `answered`, or `superseded`, which it was first. */
const isHeld = (fields: { readonly [key: string]: unknown }): boolean =>
  O.exists(stateOf(fields), (state) => DecisionState.is.answered(state) || DecisionState.is.superseded(state))

/** A `confirms:` the branch added to a decision whose copy on main has none. */
const confirmationAdded = (input: {
  readonly file: string
  readonly before: Frontmatter.Mapping
  readonly after: Frontmatter.Mapping
}): ReadonlyArray<FreezeFinding> =>
  !R.has(input.before.fields, "confirms") && R.has(input.after.fields, "confirms")
    ? [
        FreezeFinding.cases.ConfirmationAdded.make({
          file: input.file,
          line: O.getOrElse(R.get(input.after.keys, "confirms"), () => 2)
        })
      ]
    : []

/**
 * One decision as `main` holds it against the decision now: nothing when main's frontmatter cannot be read. A confirmation added
 * is found wherever both read, and a choice field added where `main` holds the decision as answered. Where `main` does
 * not hold it, nothing else is found; where the branch's frontmatter no longer reads, only that it is lost;
 * otherwise each value of main's frontmatter that the branch changed beyond the marks, and the first line of the body
 * that differs beyond a link's destination.
 *
 * @category getters
 */
export const decisionAgainstMain = (input: {
  readonly file: string
  readonly base: string
  readonly before: string
  readonly after: string
}): ReadonlyArray<FreezeFinding> => {
  const { file, base } = input
  const before = mappingOf(input.before)
  if (O.isNone(before)) return A.empty()
  const after = mappingOf(input.after)
  if (O.isNone(after))
    return isHeld(before.value.fields) ? [FreezeFinding.cases.FrontmatterLost.make({ file, base })] : []
  const confirmation = confirmationAdded({ file, before: before.value, after: after.value })
  if (!isHeld(before.value.fields)) return confirmation
  const keys = A.sort(R.keys(before.value.fields), Order.String)
  const values = A.flatMap(keys, (key) =>
    stands({ key, before: before.value, after: after.value })
      ? A.empty<FreezeFinding>()
      : [
          FreezeFinding.cases.ValueChanged.make({
            file,
            base,
            key,
            line: pipe(
              R.get(after.value.keys, key),
              O.orElse(() => R.get(before.value.keys, key)),
              O.getOrElse(() => 1)
            )
          })
        ]
  )
  const was = maskedBody(input.before)
  const now = maskedBody(input.after)
  const longest = Math.max(A.length(was.lines), A.length(now.lines))
  const same = A.makeEquivalence(Str.Equivalence)(trimmed(was.lines), trimmed(now.lines))
  // The first line that differs is looked for with the blank lines at the end kept, so it is where the change begins.
  const differs = A.findFirst(
    A.range(0, longest - 1),
    (index) => !O.makeEquivalence(Str.Equivalence)(A.get(was.lines, index), A.get(now.lines, index))
  )
  const body = O.match(same ? O.none() : differs, {
    onNone: () => A.empty<FreezeFinding>(),
    onSome: (index) => {
      const shown = O.orElse(A.get(Str.split(/\r?\n/)(bodyOf(input.after).text), index), () =>
        A.get(Str.split(/\r?\n/)(bodyOf(input.before).text), index)
      )
      return [
        FreezeFinding.cases.BodyChanged.make({
          file,
          base,
          line: now.first + Num.clamp(A.length(now.lines) - 1, { minimum: 0, maximum: index }),
          text: O.getOrElse(shown, () => "")
        })
      ]
    }
  })
  const added = A.flatMap(ChoiceKey.literals, (key) =>
    !R.has(before.value.fields, key) && R.has(after.value.fields, key)
      ? [FreezeFinding.cases.ChoiceAdded.make({ file, line: O.getOrElse(R.get(after.value.keys, key), () => 1), key })]
      : []
  )
  return A.flatten([values, added, confirmation, body])
}

/**
 * The regular decisions on disk, the ones new to main and the findings for frozen decisions.
 *
 * @category models
 */
export interface DecisionComparison {
  readonly files: ReadonlyArray<string>
  readonly fresh: HashSet.HashSet<string>
  readonly frozen: ReadonlyArray<FreezeFinding>
  readonly main: MainBase
}

/** The decision files to compare: none when only the freeze runs and main was not found, else the inventory's. */
const decisionFiles = Effect.fnUntraced(function* (input: {
  readonly found: MainBase
  readonly options: O.Option<{ readonly members?: ReadonlyArray<string>; readonly freezeOnly?: boolean }>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
  const { found } = input
  const options = O.getOrUndefined(input.options)
  if (options?.freezeOnly === true && !MainBase.guards.Found(found)) return []
  return A.filter((yield* inventory({ members: options?.members })).files, isDecisionFile)
})

/**
 * Compare both laws' decisions against the same tree and resolve each missing answer to at most one new path.
 *
 * @category programs
 */
export const compareDecisions = Effect.fn("Decisions.compareDecisions")(function* (options?: {
  readonly members?: ReadonlyArray<string>
  readonly freezeOnly?: boolean
}): Effect.fn.Return<DecisionComparison, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const found = yield* againstMain()
  const files = yield* decisionFiles({ found, options: O.fromUndefinedOr(options) })
  const uncompared = (main: MainBase.Uncompared | MainBase.NotCompared): DecisionComparison => ({
    main,
    files,
    fresh: HashSet.empty(),
    frozen: [
      MainBase.guards.Uncompared(main)
        ? FreezeFinding.cases.Uncompared.make({ problem: main.problem })
        : FreezeFinding.cases.NotCompared.make({ why: main.why })
    ]
  })
  if (!MainBase.guards.Found(found)) return uncompared(found)
  const base = found.base
  const tree = yield* repo.run("git", ["ls-tree", "-r", "--name-only", "-z", base])
  if (tree.code !== 0) return uncompared(MainBase.cases.Uncompared.make({ problem: tree.stderr }))
  const held = HashSet.fromIterable(Str.split(tree.stdout, "\0"))
  const visible = HashSet.fromIterable(files)
  const checked = yield* Effect.forEach(
    A.sort(A.filter(found.changed, isDecisionFile), Order.String),
    Effect.fnUntraced(function* (file): Effect.fn.Return<DecisionRead, RepoError | MainBase.Uncompared> {
      const path = repo.join(repo.root, file)
      const exists = HashSet.has(visible, file)
      if (!HashSet.has(held, file)) {
        if (!exists) return DecisionRead.Skipped()
        const after = yield* repo.text(path)
        return DecisionRead.Added({ file, after })
      }
      const shown = yield* repo.run("git", ["show", `${base}:${file}`])
      if (shown.code !== 0) return yield* Effect.fail(MainBase.cases.Uncompared.make({ problem: shown.stderr }))
      const before = shown.stdout
      const heldAnswer = O.exists(mappingOf(before), (main) => isHeld(main.fields))
      if (exists) {
        const after = yield* repo.text(path)
        return DecisionRead.Compared({ heldAnswer, findings: decisionAgainstMain({ file, base, before, after }) })
      }
      return heldAnswer ? DecisionRead.Missing({ file, before }) : DecisionRead.Skipped()
    }),
    { concurrency: 1 }
  ).pipe(Effect.catchTag("Uncompared", (main) => Effect.succeed(main)))
  if (MainBase.guards.Uncompared(checked)) return uncompared(checked)
  const isAdded = DecisionRead.$is("Added")
  const isMissing = DecisionRead.$is("Missing")
  const isCompared = DecisionRead.$is("Compared")
  const added = R.fromEntries(A.flatMap(checked, (one) => (isAdded(one) ? [[one.file, one.after] as const] : [])))
  const missing = R.fromEntries(A.flatMap(checked, (one) => (isMissing(one) ? [[one.file, one.before] as const] : [])))
  const compared = A.countBy(checked, (one) => isMissing(one) || (isCompared(one) && one.heldAnswer))
  const matches = R.map(missing, (before) =>
    R.keys(
      R.filter(
        added,
        (after, file) => before === after || A.isReadonlyArrayEmpty(decisionAgainstMain({ file, base, before, after }))
      )
    )
  )
  const sources = A.groupBy(A.flatten(R.values(matches)), (path) => path)
  const [moved, removed] = A.partition(R.toEntries(matches), (entry) => {
    const [, paths] = entry
    return A.isReadonlyArrayNonEmpty(paths) &&
      paths.length === 1 &&
      O.exists(R.get(sources, A.headNonEmpty(paths)), (owners) => owners.length === 1)
      ? Result.succeed(entry)
      : Result.fail(entry)
  })
  const destinations = HashSet.fromIterable(A.flatMap(moved, ([, paths]) => paths))
  const fresh = HashSet.difference(
    HashSet.fromIterable(A.filter(files, (file) => !HashSet.has(held, file))),
    destinations
  )
  const findings = A.appendAll(
    A.flatMap(checked, (one) => (isCompared(one) ? one.findings : [])),
    A.map(removed, ([file, paths]) => FreezeFinding.cases.Removed.make({ file, base, matches: paths }))
  )
  return { main: found, files, fresh, frozen: findingsOrHeld({ findings, compared }) }
})

/** The findings of the comparison, or that every decision compared is held when there is none. */
const findingsOrHeld = ({
  findings,
  compared
}: {
  readonly findings: ReadonlyArray<FreezeFinding>
  readonly compared: number
}): ReadonlyArray<FreezeFinding> =>
  A.isReadonlyArrayNonEmpty(findings)
    ? findings
    : A.of<FreezeFinding>(FreezeFinding.cases.Held.make({ decisions: compared }))

/**
 * Every change to an answered decision that the freeze refuses.
 *
 * @category programs
 */
export const freeze = Effect.fn("Decisions.freeze")(function* (): Effect.fn.Return<
  ReadonlyArray<FreezeFinding>,
  RepoError,
  Repo | FileSystem.FileSystem
> {
  return (yield* compareDecisions({ freezeOnly: true })).frozen
})
