/**
 * Look up the source of each copied line in the evidence that a rebuild reads. Only files that a copy names are opened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"

import type { Segment } from "@beep/agent-record-model/Evidence"
import { CopiedLine } from "@beep/agent-record-model/Message"

import type { ReadLine, TranscriptPart } from "./ClaudeWitness.task.ts"
import { costIn, linesIn, resultsIn } from "./ClaudeWitness.task.ts"
import type { Copies, FoundCopy, HeldFile } from "./CopiedLines.rules.ts"
import { fileOfSource, noCopies, sortCopies, sourceOf } from "./CopiedLines.rules.ts"
import type { LeftOut } from "./RefusedSessions.rules.ts"
import { refusesFile } from "./RefusedSessions.rules.ts"

/** How many sources' names are held at once. A session is copied into few others, and those lie close together. */
const heldAtOnce = 32

type IsErased = (session: string) => boolean

const heldIn = ({
  file,
  parts,
  isErased
}: {
  readonly file: string
  readonly parts: ReadonlyArray<TranscriptPart>
  readonly isErased: IsErased
}): HeldFile => {
  // Each line is let go before the next one is read. Only its ids are kept.
  const read = pipe(
    linesIn(parts),
    Iterable.map((line) => ({
      uuid: O.flatMap(line.name, ({ uuid }) => uuid),
      source: O.flatMap(line.name, (name) => sourceOf({ name, file, isErased })),
      results: resultsIn(line),
      cost: costIn(line)
    })),
    A.fromIterable
  )
  const names = A.filterMap(
    read,
    Filter.fromPredicateOption(({ uuid, source }) =>
      O.map(
        uuid,
        (id) =>
          [
            id,
            O.map(source, (from) => CopiedLine.make({ session: from.session, line: O.getOrElse(from.line, () => id) }))
          ] as const
      )
    )
  )
  return {
    lines: HashMap.fromIterable(names),
    results: HashSet.fromIterable(A.flatMap(read, ({ results }) => results)),
    costs: HashSet.fromIterable(A.flatMap(read, ({ source, cost }) => (O.isSome(source) ? [] : O.toArray(cost))))
  }
}

/** The sessions that lines of a file were copied from. */
const sessionsBehind = ({ lines }: HeldFile): HashSet.HashSet<string> =>
  lines.pipe(
    HashMap.values,
    A.fromIterable,
    A.getSomes,
    A.map(({ session }) => session),
    HashSet.fromIterable
  )

/**
 * Make the reader that tells which lines of a file count there, for all files of one rebuild.
 *
 * **Details**
 *
 * It remembers the copies whose source is nowhere, so the files must be given in the same order at every rebuild.
 *
 * @category constructors
 */
export const makeCopyReader = Effect.fnUntraced(function* <E>({
  open,
  refused
}: {
  /** The parts of a transcript, from every machine that sent it, without those of an erased session. */
  readonly open: (file: string) => Effect.Effect<ReadonlyArray<TranscriptPart>, E>
  /** The erased sessions that this machine knows of, or none where it has no list. */
  readonly refused: O.Option<LeftOut>
}): Effect.fn.Return<
  (input: { readonly segment: Segment; readonly lines: ReadonlyArray<ReadLine> }) => Effect.Effect<Copies, E>
> {
  const seen = MutableHashSet.empty<string>()
  const refuses = refusesFile(O.getOrElse(refused, () => ({ entries: [] })))
  const isErasedBeside =
    (file: string): IsErased =>
    (session) =>
      refuses({ harness: "ClaudeCode", file: fileOfSource({ file, session }) })
  const files = yield* Cache.make({
    capacity: heldAtOnce,
    lookup: (file: string) => Effect.map(open(file), (parts) => heldIn({ file, parts, isErased: isErasedBeside(file) }))
  })
  /** The files of these sessions, and of those that their lines were copied from in their turn. */
  const gather = Effect.fnUntraced(function* (input: {
    readonly file: string
    readonly sessions: HashSet.HashSet<string>
    readonly gathered: HashMap.HashMap<string, HeldFile>
  }): Effect.fn.Return<HashMap.HashMap<string, HeldFile>, E> {
    if (HashSet.isEmpty(input.sessions)) return input.gathered
    const opened = yield* Effect.forEach(
      input.sessions,
      (session) =>
        files.pipe(
          Cache.get(fileOfSource({ file: input.file, session })),
          Effect.map((held) => [session, held] as const)
        ),
      { concurrency: 1 }
    )
    const gathered = HashMap.setMany(input.gathered, opened)
    const behind = A.reduce(opened, HashSet.empty<string>(), (all, [, held]) =>
      HashSet.union(all, sessionsBehind(held))
    )
    const sessions = HashSet.filter(behind, (session) => !HashMap.has(gathered, session))
    return yield* gather({ file: input.file, sessions, gathered })
  })
  return Effect.fnUntraced(function* ({ segment, lines }): Effect.fn.Return<Copies, E> {
    const { file } = segment
    const isErased = isErasedBeside(file)
    const found = A.flatMap(lines, (line, place) =>
      pipe(
        O.flatMap(line.name, (name) => sourceOf({ name, file, isErased })),
        O.map((source): FoundCopy => ({ place, source, cost: costIn(line) })),
        O.toArray
      )
    )
    if (A.isReadonlyArrayEmpty(found)) return noCopies
    const sessions = HashSet.fromIterable(A.map(found, ({ source }) => source.session))
    const heldBy = yield* gather({ file, sessions, gathered: HashMap.empty() })
    return sortCopies({ file, found, isErased, seen, heldBy })
  })
})
