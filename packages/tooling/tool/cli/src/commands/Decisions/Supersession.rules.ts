/**
 * Supersession, held at both ends: a new decision names what it replaces in `supersedes:` (a decision whole, `<id>`,
 * or one part of it, `<id>#<part>`), and `bun run beep decisions supersede` writes the answering entry into the old
 * decision's `superseded_by:`, with `state: superseded` when the whole of it is replaced. The writer writes one end and
 * the command the other, so the check holds them equal both ways: an entry of `supersedes:` names a decision and is
 * answered on it, a mark is answered by a `supersedes:`, and `state: superseded` stands exactly where a mark names the
 * whole decision. A value written before the freeze that would be refused now stays only where `legacyValues` names it.
 *
 * **Details**
 *
 * The one thing not to break: nothing here reads the disk. The frontmatter is the corpus reader's YAML
 * (`frontmatterOf`), so a list under a key is a list, and the mark is written by editing only the lines of `state:` and
 * `superseded_by:`, every other byte of the file kept.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Scalar, isScalar, isSeq } from "yaml"

import { frontmatterOf, typeOf } from "../Docs/Corpus.rules.ts"
import { Frontmatter } from "../Docs/Corpus.schema.ts"
import { legacyValues } from "./Decisions.data.ts"
import type { LegacyKey } from "./Decisions.schema.ts"
import {
  DecisionReference,
  DecisionReferences,
  DecisionState,
  DecisionsFinding,
  LinkEntry,
  LinkKey,
  Linked,
  SupersedeFinding,
  SupersessionEnd,
  SupersessionEnds,
  Wanted,
  decisionFile,
  resolveDecisionFile
} from "./Decisions.schema.ts"

/**
 * A decision file's identifier: its path without `.md`.
 *
 * **Example** (A decision file's identifier: its path without .md)
 *
 * ```ts
 * import { idOf } from "./Supersession.rules.ts"
 *
 * idOf("decisions/2026-11-29-a.md") // => "decisions/2026-11-29-a"
 * ```
 *
 * @category converting
 */
export const idOf = (file: string): string => Str.replace(/\.md$/, "")(file)

/**
 * A reference as a link field writes it: `<id>`, or `<id>#<part>`.
 *
 * @category converting
 */
export const entryOf = (reference: Pick<DecisionReference, "decision" | "part">): string =>
  O.match(reference.part, {
    onNone: () => reference.decision,
    onSome: (part) => `${reference.decision}#${part}`
  })

/**
 * Whether a value of a key of a file is one written before the freeze and kept (`Decisions.data.ts`).
 *
 * @category predicates
 */
export const isLegacy = (input: { readonly file: string; readonly key: LegacyKey; readonly value: unknown }): boolean =>
  A.some(legacyValues, (kept) => kept.file === input.file && kept.key === input.key && kept.value === input.value)

/**
 * A schema's words for a value it refused, on one line.
 *
 * @category formatting
 */
export const saidOf = (error: S.SchemaError): string => Str.replace(/\s*\n\s*/g, "; ")(error.message)

/**
 * The decisions a link field names: none when the key is absent, and the schema's words when its value is no list of
 * decisions named.
 *
 * @category getters
 */
export const referencesOf = (input: {
  readonly fields: { readonly [key: string]: unknown }
  readonly key: LinkKey
}): Result.Result<ReadonlyArray<DecisionReference>, string> =>
  O.match(R.get(input.fields, input.key), {
    onNone: () => Result.succeed(A.empty<DecisionReference>()),
    onSome: (value) => Result.mapError(DecisionReferences.decodeUnknownResult(value), saidOf)
  })

/**
 * A decision's `state:` decoded, none when it has none or it is not a state.
 *
 * @category getters
 */
export const stateOf = (fields: { readonly [key: string]: unknown }): O.Option<DecisionState> =>
  O.flatMap(R.get(fields, "state"), DecisionState.decodeUnknownOption)

/** The line of a key, the frontmatter's first when the key is not there. */
const lineOf = (input: { readonly linked: Linked; readonly key: string }): number =>
  pipe(
    R.get(input.linked.keys, input.key),
    O.getOrElse(() => 2)
  )

/**
 * The decision files that read as a YAML mapping, each with its fields.
 *
 * @category getters
 */
export const linkedOf = (
  files: ReadonlyArray<{ readonly file: string; readonly text: string }>
): ReadonlyArray<Linked> =>
  A.flatMap(files, ({ file, text }) => {
    let confirmsQuoted = false
    const frontmatter = frontmatterOf({
      text,
      inspectMapping: (mapping) => {
        const value = mapping.get("confirms", true)
        confirmsQuoted =
          isSeq(value) &&
          A.every(
            value.items,
            (item) => isScalar(item) && (item.type === Scalar.QUOTE_DOUBLE || item.type === Scalar.QUOTE_SINGLE)
          )
      }
    })
    return Frontmatter.guards.Mapping(frontmatter)
      ? [
          Linked.make({
            file,
            confirmsQuoted,
            fields: frontmatter.fields,
            keys: frontmatter.keys,
            type: typeOf(frontmatter)
          })
        ]
      : []
  })

/** The entries of one link field of a decision, or the finding that its value is no list; nothing for a kept value. */
const entriesOf = (input: {
  readonly linked: Linked
  readonly key: LinkKey
}): Result.Result<ReadonlyArray<LinkEntry>, DecisionsFinding> => {
  const { linked, key } = input
  const line = lineOf({ linked, key })
  const kept =
    LinkKey.is.supersedes(key) &&
    O.exists(R.get(linked.fields, key), (value) => isLegacy({ file: linked.file, key: "supersedes", value }))
  if (kept) return Result.succeed(A.empty())
  return Result.match(referencesOf({ fields: linked.fields, key }), {
    onFailure: (said) => Result.fail(DecisionsFinding.cases.LinkUnread.make({ file: linked.file, line, key, said })),
    onSuccess: (references) => Result.succeed(A.map(references, (reference) => LinkEntry.make({ reference, line })))
  })
}

/** The key of one end, by which the two ends of a supersession meet. */
const keyOf = (end: { readonly old: string; readonly entry: string }): string => `${end.old}\u0000${end.entry}`

/** Whether `from` reaches `to` by the decisions each supersedes whole, each decision followed once. */
const reaches = (input: {
  readonly from: string
  readonly to: string
  readonly next: HashMap.HashMap<string, ReadonlyArray<string>>
  readonly seen: HashSet.HashSet<string>
}): boolean => {
  const { from, to, next, seen } = input
  if (from === to) return true
  if (HashSet.has(seen, from)) return false
  const onward = pipe(
    HashMap.get(next, from),
    O.getOrElse(() => A.empty<string>())
  )
  return A.some(onward, (each) => reaches({ from: each, to, next, seen: HashSet.add(seen, from) }))
}

/**
 * Every entry of `supersedes:` as the end the writer wrote, and every entry of `superseded_by:` as the command's. An
 * entry that names no decision, or the decision's own file, is no end and is said; so is the `supersedes:` of a
 * decision still open, which supersedes nothing until it is answered; one that closes a ring of decisions each
 * superseding the next whole, so that none of them would stand, is said too.
 */
const endsOf = (files: ReadonlyArray<{ readonly file: string; readonly text: string }>): SupersessionEnds => {
  const linked = linkedOf(files)
  const decisions = HashSet.fromIterable(
    A.filterMap(linked, (one) => (O.contains(one.type, "Decision") ? Result.succeed(one.file) : Result.failVoid))
  )
  const isOpen = (one: Linked): boolean => O.exists(stateOf(one.fields), DecisionState.is.open)
  // An open decision's supersedes: is not read, so its one finding is that the decision is open.
  const read = A.map(linked, (one) => ({
    linked: one,
    claims: isOpen(one)
      ? Result.succeed(A.empty<LinkEntry>())
      : entriesOf({ linked: one, key: LinkKey.Enum.supersedes }),
    marks: entriesOf({ linked: one, key: LinkKey.Enum.superseded_by })
  }))
  const unread = A.flatMap(read, ({ claims, marks }) =>
    A.flatMap([claims, marks], (said) => (Result.isFailure(said) ? [said.failure] : []))
  )
  const claimed = A.flatMap(read, ({ linked: one, claims }) =>
    Result.isSuccess(claims) ? A.map(claims.success, ({ reference, line }) => ({ one, reference, line })) : A.empty()
  )
  // An open decision has no answer, so its supersedes: replaces nothing: said once, at the key's line, and no end.
  const opened = A.flatMap(linked, (one): ReadonlyArray<DecisionsFinding> =>
    isOpen(one) && R.has(one.fields, LinkKey.Enum.supersedes)
      ? [
          DecisionsFinding.cases.OpenSupersedes.make({
            file: one.file,
            line: lineOf({ linked: one, key: LinkKey.Enum.supersedes })
          })
        ]
      : []
  )
  const resolves = (reference: Pick<DecisionReference, "decision">): boolean =>
    O.isSome(resolveDecisionFile({ reference, isDecision: (file) => HashSet.has(decisions, file) }))
  const isEnd = ({ one, reference }: (typeof claimed)[number]): boolean =>
    resolves(reference) && reference.decision !== idOf(one.file)
  const named = A.flatMap(claimed, ({ one, reference, line }): ReadonlyArray<DecisionsFinding> =>
    reference.decision === idOf(one.file)
      ? [DecisionsFinding.cases.SelfNamed.make({ file: one.file, line })]
      : resolves(reference)
        ? []
        : [DecisionsFinding.cases.NotADecision.make({ file: one.file, line, named: entryOf(reference) })]
  )
  const claims = A.flatMap(A.filter(claimed, isEnd), ({ one, reference, line }) => [
    SupersessionEnd.make({
      old: decisionFile(reference),
      entry: entryOf(DecisionReference.make({ decision: idOf(one.file), part: reference.part })),
      whole: O.isNone(reference.part),
      by: one.file,
      line
    })
  ])
  const wholly = A.filter(claims, (claim) => claim.whole)
  const next = HashMap.fromIterable(
    R.toEntries(
      R.map(
        A.groupBy(wholly, (claim) => claim.by),
        (claims) => A.map(claims, (claim) => claim.old)
      )
    )
  )
  const circular = A.flatMap(wholly, (claim): ReadonlyArray<DecisionsFinding> =>
    reaches({ from: claim.old, to: claim.by, next, seen: HashSet.empty() })
      ? [DecisionsFinding.cases.Circular.make({ file: claim.by, line: claim.line, named: idOf(claim.old) })]
      : []
  )
  const marks = A.flatMap(read, ({ linked: one, marks: said }) =>
    Result.isSuccess(said)
      ? A.map(said.success, ({ reference, line }) =>
          SupersessionEnd.make({
            old: one.file,
            entry: entryOf(reference),
            whole: O.isNone(reference.part),
            by: decisionFile(reference),
            line
          })
        )
      : A.empty()
  )
  return SupersessionEnds.make({
    linked,
    unread,
    misnamed: A.flatten([opened, named, circular]),
    claims,
    marks
  })
}

/**
 * What the check finds of supersession across every decision file: each entry of `supersedes:` that is no list, names
 * no decision, names its own file or closes a ring of whole supersessions, and each `supersedes:` of an open decision;
 * each one the old decision's `superseded_by:` does not answer, each mark no `supersedes:` answers, and each `state:`
 * that disagrees with the marks; with the count of entries answered at both ends.
 *
 * @category getters
 */
export const supersession = (
  files: ReadonlyArray<{ readonly file: string; readonly text: string }>
): {
  readonly linked: ReadonlyArray<Linked>
  readonly findings: ReadonlyArray<DecisionsFinding>
  readonly answered: number
} => {
  const { linked, unread, misnamed, claims, marks } = endsOf(files)
  const markKeys = HashSet.fromIterable(A.map(marks, keyOf))
  const claimKeys = HashSet.fromIterable(A.map(claims, keyOf))
  const unmarked = A.flatMap(claims, (claim) =>
    HashSet.has(markKeys, keyOf(claim))
      ? []
      : [DecisionsFinding.cases.Unmarked.make({ file: claim.old, by: claim.by, entry: claim.entry })]
  )
  const unclaimed = A.flatMap(marks, (mark) =>
    HashSet.has(claimKeys, keyOf(mark))
      ? []
      : [DecisionsFinding.cases.Unclaimed.make({ file: mark.old, line: mark.line, entry: mark.entry })]
  )
  const states = A.flatMap(linked, (one): ReadonlyArray<DecisionsFinding> => {
    const superseded = O.exists(stateOf(one.fields), DecisionState.is.superseded)
    const wholly = A.some(marks, (mark) => mark.old === one.file && mark.whole)
    const line = lineOf({ linked: one, key: "state" })
    if (wholly && !superseded) return [DecisionsFinding.cases.StateStale.make({ file: one.file, line })]
    if (superseded && !wholly) return [DecisionsFinding.cases.StateUnmarked.make({ file: one.file, line })]
    return []
  })
  return {
    linked,
    findings: A.flatten([unread, misnamed, unmarked, unclaimed, states]),
    answered: A.length(A.filter(claims, (claim) => HashSet.has(markKeys, keyOf(claim))))
  }
}

/**
 * The marks `decisions supersede` writes for the new decisions named (every decision when none is): for each old
 * decision their `supersedes:` names, the entries its `superseded_by:` must hold; or, when an entry of a named
 * decision's `supersedes:` is no list or names no decision, or the named decision is still open, each such entry, and
 * nothing to write.
 *
 * @category getters
 */
export const wantedMarks = (input: {
  readonly files: ReadonlyArray<{ readonly file: string; readonly text: string }>
  readonly from: ReadonlyArray<string>
}): Result.Result<ReadonlyArray<Wanted>, ReadonlyArray<SupersedeFinding>> => {
  const ends = endsOf(input.files)
  const named = (file: string): boolean => A.isReadonlyArrayEmpty(input.from) || A.contains(input.from, file)
  const refusal = (said: string) => (finding: { readonly file: string; readonly line: number }) =>
    named(finding.file) ? [SupersedeFinding.cases.Refused.make({ file: finding.file, line: finding.line, said })] : []
  const refused = A.flatMap(
    A.appendAll(ends.unread, ends.misnamed),
    DecisionsFinding.match({
      LinkUnread: (finding) => (LinkKey.is.supersedes(finding.key) ? refusal(finding.said)(finding) : []),
      NotADecision: (finding) => refusal(`${finding.named} names no decision file`)(finding),
      SelfNamed: refusal("it names this decision itself"),
      ConfirmationRefused: () => [],
      OpenSupersedes: refusal("this decision is open, and an open decision supersedes nothing until it is answered"),
      Circular: (finding) =>
        refusal(`${finding.named} supersedes this decision whole in turn, so neither would stand`)(finding),
      FrozenChanged: () => [],
      FrozenMissing: () => [],
      NewLog: () => [],
      IrregularPath: () => [],
      Misplaced: () => [],
      Misnamed: () => [],
      SharedName: () => [],
      Unreadable: () => [],
      Unmarked: () => [],
      Unclaimed: () => [],
      StateStale: () => [],
      StateUnmarked: () => [],
      Held: () => []
    })
  )
  if (A.isReadonlyArrayNonEmpty(refused)) return Result.fail(refused)
  const claims = A.filter(ends.claims, (claim) => named(claim.by))
  const olds = A.dedupe(A.map(claims, (claim) => claim.old))
  return Result.succeed(
    A.map(olds, (old) => {
      const own = A.filter(claims, (claim) => claim.old === old)
      return Wanted.make({
        old,
        entries: A.map(own, (claim) => claim.entry),
        whole: A.some(own, (claim) => claim.whole)
      })
    })
  )
}

/** A frontmatter fence: `---`, white space after it allowed, and the `\r` of a file whose lines end in CRLF. */
const isFence = (line: string): boolean => /^---[ \t]*\r?$/.test(line)

/** A line that carries on the value of the key above it: indented, or an item of a list written at the key's column. */
const continues = (line: string): boolean => /^[ \t]/.test(line) || /^-([ \t\r]|$)/.test(line)

/** A text written as a YAML string in double quotes. */
const quoted = (text: string): string => `"${pipe(text, Str.replaceAll("\\", "\\\\"), Str.replaceAll('"', '\\"'))}"`

/** What marking reads from a decision: its frontmatter, its lines, where they end, and the entries it holds. */
interface Markable {
  readonly frontmatter: Frontmatter.Mapping
  readonly lines: ReadonlyArray<string>
  readonly ending: string
  readonly closing: number
  readonly held: ReadonlyArray<string>
}

/** A decision's frontmatter read for marking, or why it cannot be marked. */
const markable = (text: string): Result.Result<Markable, string> => {
  const frontmatter = frontmatterOf(text)
  if (!Frontmatter.guards.Mapping(frontmatter)) return Result.fail("its frontmatter is no YAML mapping")
  const lines = Str.split("\n")(text)
  // A line written ends as the file's own lines do: CRLF in a file whose first line does.
  const ending = O.exists(A.head(lines), Str.endsWith("\r")) ? "\r" : ""
  const closing = A.findFirstIndex(lines, (line, index) => index > 0 && isFence(line))
  if (O.isNone(closing)) return Result.fail("its frontmatter has no closing ---")
  const existing = referencesOf({ fields: frontmatter.fields, key: "superseded_by" })
  if (Result.isFailure(existing)) {
    return Result.fail(`its superseded_by: is no list of decisions named: ${existing.failure}`)
  }
  return Result.succeed({ frontmatter, lines, ending, closing: closing.value, held: A.map(existing.success, entryOf) })
}

/** Whether marking sets `state:` to `superseded`: an entry names the whole decision and its state does not say so. */
const restates = (marking: {
  readonly whole: boolean
  readonly fields: { readonly [key: string]: unknown }
}): boolean => marking.whole && !O.exists(stateOf(marking.fields), DecisionState.is.superseded)

/** The lines with the one of `state:` set to `superseded`, or unchanged when there is no such line. */
const supersededState = (input: {
  readonly lines: ReadonlyArray<string>
  readonly stateLine: O.Option<number>
  readonly ending: string
}): ReadonlyArray<string> =>
  pipe(
    input.stateLine,
    O.flatMap((line) => A.replace(input.lines, line - 1, `state: superseded${input.ending}`)),
    O.getOrElse(() => input.lines)
  )

/**
 * The lines with `superseded_by:` written as the list of entries: in place of the key and its items where it is, or
 * before the closing fence where it is not.
 */
const withSupersededBy = (input: {
  readonly lines: ReadonlyArray<string>
  readonly keyLine: O.Option<number>
  readonly closing: number
  readonly entries: ReadonlyArray<string>
  readonly ending: string
}): ReadonlyArray<string> => {
  const { lines, closing, ending } = input
  const written = A.prepend(
    A.map(input.entries, (entry) => `  - ${quoted(entry)}${ending}`),
    `superseded_by:${ending}`
  )
  return O.match(input.keyLine, {
    onNone: () => A.appendAll(A.appendAll(A.take(lines, closing), written), A.drop(lines, closing)),
    onSome: (line) => {
      const start = line - 1
      const after = A.takeWhile(
        A.drop(lines, start + 1),
        (each, index) => start + 1 + index < closing && continues(each)
      )
      return A.appendAll(A.appendAll(A.take(lines, start), written), A.drop(lines, start + 1 + A.length(after)))
    }
  })
}

/**
 * An old decision's text with entries added to its `superseded_by:` (the key added before the closing fence when the
 * file has none) and, when one names the whole decision, its `state:` set to `superseded`. Every other line is kept
 * byte for byte, and a line written ends as the file's lines end (LF or CRLF), so the freeze sees only the mark. None when nothing changes; the reason when the frontmatter cannot be
 * edited.
 *
 * @category combinators
 */
export const markedText = (input: {
  readonly file: string
  readonly text: string
  readonly entries: ReadonlyArray<string>
  readonly whole: boolean
}): Result.Result<O.Option<string>, SupersedeFinding> => {
  const { file, text } = input
  const refuse = (said: string) => Result.fail(SupersedeFinding.cases.Unmarkable.make({ file, said }))
  const place = markable(text)
  if (Result.isFailure(place)) return refuse(place.failure)
  const { frontmatter, lines, ending, closing, held } = place.success
  const all = A.dedupe(A.appendAll(held, input.entries))
  const stateLine = R.get(frontmatter.keys, "state")
  const restate = restates({ whole: input.whole, fields: frontmatter.fields })
  if (restate && O.isNone(stateLine)) return refuse("it has no state:")
  if (A.length(all) === A.length(held) && !restate) return Result.succeed(O.none())
  const stated = restate ? supersededState({ lines, stateLine, ending }) : lines
  const marked = withSupersededBy({
    lines: stated,
    keyLine: R.get(frontmatter.keys, "superseded_by"),
    closing,
    entries: all,
    ending
  })
  return Result.succeed(O.some(A.join(marked, "\n")))
}

/**
 * The decision a path or an identifier names, as a file from the root: `.md` added when it has none.
 *
 * @category converting
 */
export const decisionFileOf = (named: string): string => (Str.endsWith(".md")(named) ? named : `${named}.md`)
