/**
 * Which lines of a Claude Code transcript were copied from another session, and which of those count where they stand.
 *
 * **Details**
 *
 * The harness and T3 Code begin some sessions with lines of another one. The one thing not to break: a copy is left out
 * only where the line that it repeats counts elsewhere or was erased, so no words are lost and none count twice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { CopiedLine } from "@beep/agent-record-model/Message"

import type { LineName } from "./ClaudeTranscript.schema.ts"
import { isBesideParent, sessionOf } from "./SessionFile.rules.ts"

/**
 * The line that a copy repeats, as the copy names it
 *
 * @category models
 */
export interface Source {
  readonly session: string
  /** Nothing where the copy names only the session. */
  readonly line: O.Option<string>
}

/**
 * The line that a line of a file was copied from, or nothing where it was written there.
 *
 * **Details**
 *
 * Without a word on its source, a line that names another session than its file does was copied with its own name. A
 * copied answer can name its file's session and still keep the one that asked for it. A sub-agent's transcript beside
 * its session's names that session in every line and copies nothing. Its lines still go with an erased session, so
 * there that session is given as the source. An erased session that the line names goes before the one it was copied
 * from. That one can be missing, and the line would then be kept.
 *
 * **Gotchas**
 *
 * Only what the line itself says counts. A file can say that it was made from another session, but not which of its
 * lines were copied. A line of its own session in a sub-agent's file is not compared with that session's transcript.
 *
 * @category getters
 */
export const sourceOf = ({
  name,
  file,
  isErased
}: {
  readonly name: LineName
  readonly file: string
  /** Whether the session was erased, whoever sent it. */
  readonly isErased: (session: string) => boolean
}): O.Option<Source> => {
  const isWrittenHere = (session: string): boolean => isBesideParent(file) && !isErased(session)
  return O.flatMap(sessionOf({ harness: "ClaudeCode", file }), (own) => {
    const others = pipe(
      A.getSomes([name.sessionId, name.requestSessionId]),
      A.filter((session) => session !== own && !isWrittenHere(session)),
      A.map((session): Source => ({ session, line: name.uuid }))
    )
    const forkedFrom = name.forkedFrom.pipe(
      O.map(({ sessionId, messageUuid }) => ({ session: sessionId, line: O.orElse(messageUuid, () => name.uuid) })),
      O.filter(({ session }) => session !== own)
    )
    return A.findFirst(others, ({ session }) => isErased(session)).pipe(
      O.orElse(() => forkedFrom),
      O.orElse(() => A.head(others))
    )
  })
}

/**
 * The file that holds a line's source: the same place under the other session.
 *
 * @category getters
 */
export const fileOfSource = ({ file, session }: { readonly file: string; readonly session: string }): string =>
  O.match(Str.indexOf("/")(file), {
    onNone: () => `${session}.jsonl`,
    onSome: (at) => `${session}${Str.slice(at)(file)}`
  })

/**
 * What a session's file holds that a copy of its lines is compared with
 *
 * @category models
 */
export interface HeldFile {
  /** The names of its lines, each with the line it was copied from in its turn. */
  readonly lines: HashMap.HashMap<string, O.Option<CopiedLine>>
  /** The tool uses whose result stands there. */
  readonly results: HashSet.HashSet<string>
  /** The answers written there whose cost stands there. */
  readonly costs: HashSet.HashSet<string>
}

/**
 * What a copied line comes to in the file it stands in
 *
 * @category models
 */
export type CopyFate = Data.TaggedEnum<{
  readonly Kept: { readonly copied: O.Option<CopiedLine>; readonly through: ReadonlyArray<string> }
  readonly Repeated: {}
  readonly OfErased: {}
}>

/**
 * What a copied line comes to in the file it stands in.
 *
 * **Details**
 *
 * `Kept` counts here, for want of its source, and says what it repeats where the copy names it, and through which
 * sessions it came. `Repeated` counts in another transcript. `OfErased` was copied from an erased session and counts nowhere.
 *
 * @see {@link sortCopies} for what decides it
 * @category models
 */
export const CopyFate = Data.taggedEnum<CopyFate>()

/**
 * What the copied lines of one file come to
 *
 * @category models
 */
export interface Copies {
  /** The fate of each copied line, by its place. A line without one was written here. */
  readonly fates: HashMap.HashMap<number, CopyFate>
  /** The places of the copied answers whose cost counts here, since no other transcript has it. */
  readonly paid: HashSet.HashSet<number>
  /** The tool uses whose result one of the sources holds. */
  readonly answered: HashSet.HashSet<string>
}

/**
 * How many copied lines were left out, how many of an erased session were, and how many count for want of their source
 *
 * @category models
 */
export interface CopyCounts {
  readonly repeated: number
  readonly ofErased: number
  readonly unresolved: number
}

/**
 * No copied line at all.
 *
 * @category constants
 */
export const noCopies: Copies = { fates: HashMap.empty(), paid: HashSet.empty(), answered: HashSet.empty() }

/**
 * How many copied lines a file has of each fate.
 *
 * @category converting
 */
export const countCopies = ({ fates }: Pick<Copies, "fates">): CopyCounts => {
  const count = (is: (fate: CopyFate) => boolean): number => fates.pipe(HashMap.filter(is), HashMap.size)
  return {
    repeated: count(CopyFate.$is("Repeated")),
    ofErased: count(CopyFate.$is("OfErased")),
    unresolved: count(CopyFate.$is("Kept"))
  }
}

/**
 * What a rebuild's summary says of the copied lines it met, and nothing where it met none.
 *
 * @category formatting
 */
export const copiesNotice = ({ repeated, ofErased, unresolved }: CopyCounts): string =>
  A.join(
    A.getSomes([
      O.map(
        O.liftPredicate(Num.isGreaterThan(0))(repeated),
        (count) => ` Copied lines left out, since another transcript holds them: ${count}.`
      ),
      O.map(
        O.liftPredicate(Num.isGreaterThan(0))(ofErased),
        (count) => ` Copied lines of erased sessions left out: ${count}.`
      ),
      O.map(
        O.liftPredicate(Num.isGreaterThan(0))(unresolved),
        (count) => ` Copied lines counted where they stand, since their source is not here: ${count}.`
      )
    ]),
    ""
  )

/**
 * Two counts as one.
 *
 * @category combinators
 */
export const addCounts = ({ left, right }: { readonly left: CopyCounts; readonly right: CopyCounts }): CopyCounts => ({
  repeated: Num.sum(left.repeated, right.repeated),
  ofErased: Num.sum(left.ofErased, right.ofErased),
  unresolved: Num.sum(left.unresolved, right.unresolved)
})

/** Where the copies of a line lead back to: a file it was written in, an erased session, or a name that is not here. */
type Origin = Data.TaggedEnum<{
  readonly Written: {}
  readonly Erased: {}
  readonly Lost: { readonly key: string; readonly through: ReadonlyArray<string> }
}>
const Origin = Data.taggedEnum<Origin>()

type HeldBySession = HashMap.HashMap<string, HeldFile>

/**
 * Follow a copy from source to source. Transcripts that name each other in a ring have no first one, so the ring goes
 * by the smallest name in it, which is the same from wherever one enters.
 */
const originOf = (input: {
  readonly copied: CopiedLine
  readonly heldBy: HeldBySession
  readonly isErased: (session: string) => boolean
}): Origin => {
  const nameOf = ({ session, line }: CopiedLine): string => `${session}/${line}`
  const follow = ({ at, passed }: { readonly at: CopiedLine; readonly passed: ReadonlyArray<CopiedLine> }): Origin => {
    const key = nameOf(at)
    const through = A.dedupe(A.map(A.append(passed, at), ({ session }) => session))
    const ring = A.dropWhile(A.map(passed, nameOf), (one) => one !== key)
    if (A.isReadonlyArrayNonEmpty(ring)) return Origin.Lost({ key: A.min(ring, Order.String), through })
    return HashMap.get(input.heldBy, at.session).pipe(
      O.flatMap(({ lines }) => HashMap.get(lines, at.line)),
      O.match({
        onNone: () => (input.isErased(at.session) ? Origin.Erased() : Origin.Lost({ key, through })),
        onSome: O.match({
          onNone: () => Origin.Written(),
          onSome: (next) => follow({ at: next, passed: A.append(passed, at) })
        })
      })
    )
  }
  return follow({ at: input.copied, passed: [] })
}

/** Add a name, and tell whether it was new. */
const isFirst = ({
  seen,
  key
}: {
  readonly seen: MutableHashSet.MutableHashSet<string>
  readonly key: string
}): boolean => {
  if (MutableHashSet.has(seen, key)) return false
  MutableHashSet.add(seen, key)
  return true
}

/**
 * A copied line as it was found in a file
 *
 * @category models
 */
export interface FoundCopy {
  readonly place: number
  readonly source: Source
  /** The answer that the line is part of, where it says what the answer cost. */
  readonly cost: O.Option<string>
}

/**
 * Sort out the copied lines of one file.
 *
 * **Details**
 *
 * A copy whose source is held is left out before anything asks whether that session was erased, since another machine
 * can still hold it.
 *
 * `seen` holds each line that was kept for want of its source, and each answer whose cost was, over all files. It gains
 * those of this one. So several copies of what is nowhere else count once. A copy that does not name its line cannot be
 * told from others, and is kept.
 *
 * T3 Code sets the tokens of a copied answer to zero, and an answer can take several lines that each repeat its cost.
 * So the cost is looked for apart from the line: a copy that is left out can be the only one that still has it.
 *
 * @category converting
 */
export const sortCopies = ({
  file,
  found,
  heldBy,
  isErased,
  seen
}: {
  readonly file: string
  readonly found: ReadonlyArray<FoundCopy>
  /** The sources' files by their sessions, and those that they were copied from in their turn. */
  readonly heldBy: HeldBySession
  /** Whether the session was erased, whoever sent it. */
  readonly isErased: (session: string) => boolean
  readonly seen: MutableHashSet.MutableHashSet<string>
}): Copies => {
  const fateOf = ({ session, line }: Source): CopyFate => {
    if (O.isNone(line)) {
      return isErased(session) ? CopyFate.OfErased() : CopyFate.Kept({ copied: O.none(), through: [session] })
    }
    const copied = CopiedLine.make({ session, line: line.value })
    return Origin.$match(originOf({ copied, heldBy, isErased }), {
      Written: () => CopyFate.Repeated(),
      Erased: () => CopyFate.OfErased(),
      Lost: ({ key, through }) =>
        isFirst({ seen, key: `line ${key}` }) ? CopyFate.Kept({ copied: O.some(copied), through }) : CopyFate.Repeated()
    })
  }
  const fates = HashMap.fromIterable(A.map(found, ({ place, source }) => [place, fateOf(source)] as const))
  const isOfErased = (place: number): boolean => O.exists(HashMap.get(fates, place), CopyFate.$is("OfErased"))
  const others = O.match(sessionOf({ harness: "ClaudeCode", file }), {
    onNone: () => heldBy,
    onSome: (own) => HashMap.remove(heldBy, own)
  })
  const inOthers = (pick: (held: HeldFile) => HashSet.HashSet<string>): HashSet.HashSet<string> =>
    HashMap.reduce(others, HashSet.empty<string>(), (all, held) => HashSet.union(all, pick(held)))
  const costs = inOthers((held) => held.costs)
  const unpaid = A.filter(
    found,
    ({ place, cost }) =>
      !isOfErased(place) &&
      O.exists(cost, (answer) => !HashSet.has(costs, answer) && !MutableHashSet.has(seen, `cost ${answer}`))
  )
  A.forEach(
    A.filterMap(
      unpaid,
      Filter.fromPredicateOption(({ cost }: FoundCopy) => cost)
    ),
    (answer) => MutableHashSet.add(seen, `cost ${answer}`)
  )
  return {
    fates,
    paid: HashSet.fromIterable(A.map(unpaid, ({ place }) => place)),
    answered: inOthers((held) => held.results)
  }
}
