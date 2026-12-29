/**
 * Invented sessions as the rules that link threads take them: what each opens with and what it gave a tool for others.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { OwnerSigns } from "@beep/agent-record-model/Placement"

import { Opening } from "../../src/ClaudeLine.schema.ts"
import type { SessionStart } from "../../src/ThreadLinks.rules.ts"
import { ThreadPart } from "../../src/Threads.rules.ts"

const start = DateTime.makeUnsafe("2031-01-01T00:00:00Z")
const after = (seconds: number) => start.pipe(DateTime.add({ seconds }), DateTime.toUtc)

/**
 * One invented session, in T3 Code unless said otherwise.
 *
 * **Details**
 *
 * Every `at` is in seconds from one start. A message in `tells` without one is a line that has no time.
 *
 * @category constructors
 */
export const sessionStart = ({
  name,
  says,
  at = 0,
  isInT3 = true,
  tells = [],
  hasSource = false,
  ...part
}: Partial<Pick<ThreadPart, "sameThreadAs" | "startedBy" | "signs">> & {
  readonly name: string
  readonly says?: string
  readonly at?: number
  readonly isInT3?: boolean
  readonly tells?: ReadonlyArray<{ readonly words: string; readonly at?: number }>
  readonly hasSource?: boolean
}): SessionStart => ({
  part: ThreadPart.make({
    session: name,
    sameThreadAs: [],
    startedBy: [],
    signs: OwnerSigns.make({}),
    size: ByteSize.bytes(100),
    changedAt: start,
    ...part
  }),
  opening: O.map(O.fromUndefinedOr(says), (words) => Opening.make({ words, at: O.some(after(at)), isInT3 })),
  told: A.map(tells, (one) => ({ words: one.words, at: O.map(O.fromUndefinedOr(one.at), after) })),
  hasSource
})
