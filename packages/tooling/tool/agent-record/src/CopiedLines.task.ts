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
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"

import type { Segment } from "@beep/agent-record-model/Evidence"

import type { ReadLine, TranscriptPart } from "./ClaudeWitness.task.ts"
import { readTranscript } from "./ClaudeWitness.task.ts"
import type { Copies, HeldLines, Source } from "./CopiedLines.rules.ts"
import { fileOfSource, noCopies, sortCopies, sourceOf } from "./CopiedLines.rules.ts"
import { refusesFile } from "./RefusedSessions.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"

/** How many sources' names are held at once. A session is copied into few others, and those lie close together. */
const heldAtOnce = 32

const namesIn = ({
  file,
  parts
}: {
  readonly file: string
  readonly parts: ReadonlyArray<TranscriptPart>
}): HeldLines =>
  pipe(
    readTranscript(parts),
    A.filterMap(
      Filter.fromPredicateOption(({ name }) =>
        O.flatMap(name, (named) =>
          O.map(named.uuid, (line) => [line, O.map(sourceOf({ name: named, file }), ({ session }) => session)] as const)
        )
      )
    ),
    HashMap.fromIterable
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
  readonly refused: Pick<RefusedSessions, "entries">
}): Effect.fn.Return<
  (input: { readonly segment: Segment; readonly lines: ReadonlyArray<ReadLine> }) => Effect.Effect<Copies, E>
> {
  const seen = MutableHashSet.empty<string>()
  const refuses = refusesFile(refused)
  const names = yield* Cache.make({
    capacity: heldAtOnce,
    lookup: (file: string) => Effect.map(open(file), (parts) => namesIn({ file, parts }))
  })
  return Effect.fnUntraced(function* ({ segment, lines }): Effect.fn.Return<Copies, E> {
    const { file } = segment
    const sources = A.flatMap(lines, ({ name }, place) =>
      pipe(
        O.flatMap(name, (named) => sourceOf({ name: named, file })),
        O.map((source): readonly [number, Source] => [place, source]),
        O.toArray
      )
    )
    if (A.isReadonlyArrayEmpty(sources)) return noCopies
    const isErased = (session: string): boolean =>
      refuses({ harness: "ClaudeCode", file: fileOfSource({ file, session }) })
    const sessions = A.dedupe(A.map(sources, ([, { session }]) => session))
    const heldBy = yield* Effect.forEach(
      sessions,
      (session) =>
        names.pipe(
          Cache.get(fileOfSource({ file, session })),
          Effect.map((held) => [session, held] as const)
        ),
      { concurrency: 1 }
    )
    return sortCopies({ file, sources, isErased, seen, heldBy: HashMap.fromIterable(heldBy) })
  })
})
