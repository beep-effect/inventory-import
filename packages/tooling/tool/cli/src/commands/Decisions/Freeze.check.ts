/**
 * The part of `docs check` that freezes a decision once `main` holds it as answered (goals/decisions-frozen, step 1;
 * explorations/knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md): on a branch, its body and
 * the values of its frontmatter stay as `main` has them. Every file of a `decisions/` folder is held, the root's, an
 * exploration's and a goal's (2026-12-03-the-freeze-covers-every-decision.md). A change of mind is a new decision
 * whose `supersedes:` names the old one, and each refusal says how.
 *
 * Three edits pass. A key `main` lacks may be added. A link's destination may change, its text and every other
 * character of the body kept: the step-1 Markdown reader (`Docs/Markdown.rules.ts`) finds each link's destination in
 * both texts, takes it out of its line, and what is left must be the same. And the marks `decisions supersede` writes:
 * entries added to `superseded_by:` (none taken away), and `state:` from `answered` to `superseded` when an entry of
 * `superseded_by:` names the whole decision. That the marks answer a real `supersedes:` is `Decisions.check.ts`'s.
 *
 * Held: a decision `main` holds as `answered` or `superseded` (a superseded one was answered first). One `main` holds
 * as `open` may be answered, and a decision `main` does not hold comes in whole. A decision removed, or moved (a rename
 * reads as its old path gone), is refused.
 *
 * Compared with `main`, not with a hash as the frozen logs are, and on a branch of Markdown alone too, which the plan
 * law leaves (explorations/knowledge-format/decisions/2026-12-03-a-decision-is-compared-with-main.md): the base and
 * the files changed are `Docs/AgainstMain.task.ts`'s, the plan law's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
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
import { isDecisionFile } from "./Decisions.rules.ts"
import { FreezeFinding } from "./Decisions.schema.ts"
import { entryOf, idOf, referencesOf } from "./Supersession.rules.ts"

/** How a frozen decision is changed instead, said after every refusal. */
const instead = (file: string): string =>
  "    A decision is frozen once answered (explorations/knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md).\n" +
  `    Put it back as main has it (git checkout origin/main -- ${file}), and write the change of mind as a new decision\n` +
  "    whose frontmatter names this one, whole or one part of it:\n" +
  "      supersedes:\n" +
  `        - "${idOf(file)}"\n` +
  `        - "${idOf(file)}#<the part, in your words>"\n` +
  "    then run `bun run beep decisions supersede <new file>`, which marks this one. In a frozen decision a link's target\n" +
  "    may be repaired and a key main lacks may be added; nothing else changes."

const refused = (input: { readonly said: string; readonly file: string }): Line =>
  err(`docs:check FAIL  ${input.said}\n${instead(input.file)}`)

/** A line as a refusal quotes it: at most 80 characters. */
const quoted = (text: string): string => (Str.length(text) > 80 ? `${Str.slice(0, 77)(text)}...` : text)

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const freezeSentence: (finding: FreezeFinding) => Line = FreezeFinding.match({
  BodyChanged: ({ file, line, text }) =>
    refused({ file, said: `${file}:${line} changes a decision main holds as answered: '${quoted(text)}'.` }),
  ValueChanged: ({ file, line, key }) =>
    refused({ file, said: `${file}:${line} changes '${key}:', a value of a decision main holds as answered.` }),
  FrontmatterLost: ({ file }) =>
    refused({ file, said: `${file}'s frontmatter no longer reads as a YAML mapping, and main holds it as answered.` }),
  Removed: ({ file }) => refused({ file, said: `${file} is gone, and main holds it as answered.` }),
  Uncompared: ({ problem }) => err(`docs:check FAIL  the decisions could not be compared with main: ${problem}`),
  NotCompared: ({ why }) => out(`docs:check OK  the decisions were not compared with main: ${why}`),
  Held: ({ decisions }) =>
    out(
      `docs:check OK  the ${decisions} decisions main holds as answered that this branch changes keep their words and values, but for repaired link targets, new keys and the marks of decisions supersede`
    )
})

/** A frontmatter as YAML reads it, when it is a mapping. */
const mappingOf = (text: string): O.Option<Frontmatter.Mapping> => {
  const frontmatter = frontmatterOf(text)
  return Frontmatter.guards.Mapping(frontmatter) ? O.some(frontmatter) : O.none()
}

/** A text written as a pattern that matches it and nothing else. */
const literally = (text: string): RegExp => new RegExp(Str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")(text), "g")

/**
 * Where a link's destination is written in its line, at or after `from`: the first place a `(`, a `<` or a
 * definition's `]:` opens, else the first place at all. None when the line does not hold it as written (an escape
 * the reader undid), so the line is compared whole.
 */
const destinationIn = (input: {
  readonly line: string
  readonly destination: string
  readonly from: number
}): O.Option<number> => {
  const pattern = literally(input.destination)
  pattern.lastIndex = input.from
  const places: Array<number> = []
  for (let found = pattern.exec(input.line); found !== null; found = pattern.exec(input.line)) {
    places.push(found.index)
    pattern.lastIndex = found.index + 1
  }
  const opened = A.findFirst(places, (at) => {
    const before = Str.slice(0, at)(input.line)
    return Str.endsWith("(")(before) || Str.endsWith("<")(before) || /\]:[ \t]*$/.test(before)
  })
  return O.orElse(opened, () => A.head(places))
}

/** A mark put where a destination was. */
const mark = "\u0000"

/**
 * A document's body as lines, with the destination of each link its body writes replaced by one mark: two bodies that
 * differ only in where their links lead read the same.
 */
const maskedBody = (text: string): { readonly first: number; readonly lines: ReadonlyArray<string> } => {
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
  return { first: body.first, lines: masked.lines }
}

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

/** Whether a value of main's still stands on the branch, or was changed only as `decisions supersede` changes it. */
const stands = (input: {
  readonly key: string
  readonly before: Frontmatter.Mapping
  readonly after: Frontmatter.Mapping
}): boolean => {
  const { key, before, after } = input
  const was = R.get(before.fields, key)
  const now = R.get(after.fields, key)
  if (key === "superseded_by") {
    const kept = HashSet.fromIterable(marksOf(after.fields))
    return O.isSome(now) && A.every(marksOf(before.fields), (entry) => HashSet.has(kept, entry))
  }
  if (key === "state" && O.contains(was, "answered") && O.contains(now, "superseded")) return markedWhole(after.fields)
  return O.isSome(was) && O.isSome(now) && O.contains(now, was.value)
}

/** Whether `main` holds a decision as answered: its state is `answered`, or `superseded`, which it was first. */
const isHeld = (fields: { readonly [key: string]: unknown }): boolean =>
  O.contains(R.get(fields, "state"), "answered") || O.contains(R.get(fields, "state"), "superseded")

/**
 * One decision as `main` holds it against the decision now: nothing when `main` does not hold it as answered;
 * otherwise each value of main's frontmatter that the branch changed beyond the marks, and the first line of the body
 * that differs beyond a link's destination.
 *
 * @category rules
 */
export const decisionAgainstMain = (input: {
  readonly file: string
  readonly before: string
  readonly after: string
}): ReadonlyArray<FreezeFinding> => {
  const { file } = input
  const before = mappingOf(input.before)
  if (O.isNone(before) || !isHeld(before.value.fields)) return A.empty()
  const after = mappingOf(input.after)
  if (O.isNone(after)) return [FreezeFinding.cases.FrontmatterLost.make({ file })]
  const keys = A.sort(R.keys(before.value.fields), Order.String)
  const values = A.flatMap(keys, (key) =>
    stands({ key, before: before.value, after: after.value })
      ? A.empty<FreezeFinding>()
      : [
          FreezeFinding.cases.ValueChanged.make({
            file,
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
  const differs = A.findFirst(
    A.range(0, longest - 1),
    (index) => !O.makeEquivalence(Str.Equivalence)(A.get(was.lines, index), A.get(now.lines, index))
  )
  const body = O.match(differs, {
    onNone: () => A.empty<FreezeFinding>(),
    onSome: (index) => {
      const shown = O.orElse(A.get(Str.split(/\r?\n/)(bodyOf(input.after).text), index), () =>
        A.get(Str.split(/\r?\n/)(bodyOf(input.before).text), index)
      )
      return [
        FreezeFinding.cases.BodyChanged.make({
          file,
          line: now.first + Math.min(index, Math.max(A.length(now.lines) - 1, 0)),
          text: O.getOrElse(shown, () => "")
        })
      ]
    }
  })
  return A.appendAll(values, body)
}

/**
 * Every decision `main` holds as answered that this branch changes, against main.
 *
 * @category rules
 */
export const freeze = Effect.fn("Decisions.freeze")(function* (): Effect.fn.Return<
  ReadonlyArray<FreezeFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const found = yield* againstMain()
  if (MainBase.guards.Uncompared(found)) return [FreezeFinding.cases.Uncompared.make({ problem: found.problem })]
  if (MainBase.guards.NotCompared(found)) return [FreezeFinding.cases.NotCompared.make({ why: found.why })]
  const files = A.sort(A.filter(found.changed, isDecisionFile), Order.String)
  const read = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file: string): Effect.fn.Return<O.Option<ReadonlyArray<FreezeFinding>>, RepoError> {
      const shown = yield* repo.run("git", ["show", `${found.base}:${file}`])
      if (shown.code !== 0) return O.none()
      const path = repo.join(repo.root, file)
      if (!(yield* repo.exists(path))) {
        return O.some(
          O.exists(mappingOf(shown.stdout), (main) => isHeld(main.fields))
            ? [FreezeFinding.cases.Removed.make({ file })]
            : A.empty<FreezeFinding>()
        )
      }
      const before = shown.stdout
      if (!O.exists(mappingOf(before), (main) => isHeld(main.fields))) return O.none()
      const after = yield* repo.text(path)
      return O.some(decisionAgainstMain({ file, before, after }))
    }),
    { concurrency: 1 }
  )
  const compared = A.getSomes(read)
  const findings = A.flatten(compared)
  return A.isReadonlyArrayNonEmpty(findings)
    ? findings
    : A.of<FreezeFinding>(FreezeFinding.cases.Held.make({ decisions: A.length(compared) }))
})
