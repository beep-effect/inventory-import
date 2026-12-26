/**
 * Which lines of a Claude Code transcript were copied from another session, and which of those count where they stand.
 *
 * **Details**
 *
 * The harness and T3 Code begin some sessions with lines of another one. The one thing not to break: a copy is left out
 * only where the line that it repeats is held elsewhere or was erased, so no words are lost and none count twice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { CopiedLine } from "@beep/agent-record-model/Message"

import type { LineName } from "./ClaudeTranscript.schema.ts"
import { sessionOf } from "./SessionFile.rules.ts"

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
 * Without a word on its source, a line that names another session than its file does was copied with its own name.
 *
 * @category getters
 */
export const sourceOf = ({ name, file }: { readonly name: LineName; readonly file: string }): O.Option<Source> =>
  O.flatMap(sessionOf({ harness: "ClaudeCode", file }), (own) =>
    name.forkedFrom.pipe(
      O.map(({ sessionId, messageUuid }) => ({ session: sessionId, line: O.orElse(messageUuid, () => name.uuid) })),
      O.orElse(() => O.map(name.sessionId, (session) => ({ session, line: name.uuid }))),
      O.filter(({ session }) => session !== own)
    )
  )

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
 * The names of the lines that a session's file holds, each with the session it was copied from in its turn
 *
 * @category models
 */
export type HeldLines = HashMap.HashMap<string, O.Option<string>>

/**
 * What the lines of one file come to once the copies among them were looked up
 *
 * @category models
 */
export interface Copies {
  /** The places of the lines that do not count here. */
  readonly leftOut: HashSet.HashSet<number>
  /** The places of the copies that count here, with what each repeats. */
  readonly kept: HashMap.HashMap<number, CopiedLine>
  readonly counts: CopyCounts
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
export const noCopies: Copies = {
  leftOut: HashSet.empty(),
  kept: HashMap.empty(),
  counts: { repeated: 0, ofErased: 0, unresolved: 0 }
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
        (count) => ` Copied lines left out, since the session they come from holds them: ${count}.`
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

/** Whether the source holds the line itself. Two files that each call the other the source would lose it otherwise. */
const isHeld = ({
  held,
  line,
  own
}: {
  readonly held: O.Option<HeldLines>
  readonly line: string
  readonly own: O.Option<string>
}): boolean =>
  held.pipe(
    O.flatMap(HashMap.get(line)),
    O.exists((from) => !O.exists(from, (session) => O.contains(own, session)))
  )

/**
 * Sort out the copied lines of one file.
 *
 * **Details**
 *
 * A copy whose source is held is left out before anything asks whether that session was erased, since another machine
 * can still hold it.
 *
 * `seen` holds each copy that was kept for want of its source, over all files, and gains those of this one. So several
 * copies of a line that is nowhere else count once. A copy that does not name its line cannot be told from others, and
 * is kept.
 *
 * @category converting
 */
export const sortCopies = ({
  file,
  sources,
  heldBy,
  isErased,
  seen
}: {
  readonly file: string
  /** The copied lines, by their places. */
  readonly sources: ReadonlyArray<readonly [place: number, source: Source]>
  readonly heldBy: HashMap.HashMap<string, HeldLines>
  /** Whether the session was erased, whoever sent it. */
  readonly isErased: (session: string) => boolean
  readonly seen: MutableHashSet.MutableHashSet<string>
}): Copies => {
  const own = sessionOf({ harness: "ClaudeCode", file })
  const without = ({ copies, place, count }: { copies: Copies; place: number; count: "repeated" | "ofErased" }) => ({
    ...copies,
    leftOut: HashSet.add(copies.leftOut, place),
    counts: { ...copies.counts, [count]: copies.counts[count] + 1 }
  })
  return A.reduce(sources, noCopies, (copies, [place, { session, line }]): Copies => {
    if (O.exists(line, (named) => isHeld({ held: HashMap.get(heldBy, session), line: named, own })))
      return without({ copies, place, count: "repeated" })
    if (isErased(session)) return without({ copies, place, count: "ofErased" })
    const counts = { ...copies.counts, unresolved: copies.counts.unresolved + 1 }
    if (O.isNone(line)) return { ...copies, counts }
    const key = `${session}/${line.value}`
    if (MutableHashSet.has(seen, key)) return without({ copies, place, count: "repeated" })
    MutableHashSet.add(seen, key)
    const kept = HashMap.set(copies.kept, place, CopiedLine.make({ session, line: line.value }))
    return { ...copies, kept, counts }
  })
}
