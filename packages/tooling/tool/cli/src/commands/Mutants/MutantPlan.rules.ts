/**
 * What a mutant's recorded evidence is, what running it weighs, and which mutants of a package one job of a night
 * takes. Every function here is pure: `Mutants.task.ts` runs what they choose.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Mutant } from "./Mutants.schema.ts"
import { Holder, JudgeMode } from "./Mutants.schema.ts"

/**
 * What a mutant with no time on record is taken to weigh, near the middle of those that have one. It places the
 * mutant in a part and decides nothing else: the mutant runs whatever it weighs.
 *
 * @category constants
 */
export const untimed = Duration.seconds(15)

/**
 * What running every file adds to a mutant's evidence: the other story files and the proof of one a story holds.
 *
 * @category constants
 */
export const everyFileAdds = Duration.seconds(40)

/**
 * The test files one copy runs: a proof, story files, or both.
 *
 * @category models
 */
export interface GivenFiles {
  readonly proof: O.Option<string>
  readonly stories: ReadonlyArray<string>
}

/**
 * One part of a list cut into `total`, counted from 1.
 *
 * @category models
 */
export interface Part {
  readonly index: number
  readonly total: number
}

/**
 * One turn of a rotation of `total` nights: the one named, or the day's own when none is.
 *
 * @category models
 */
export interface Turn {
  readonly index: O.Option<number>
  readonly total: number
}

/**
 * A test file's name without its folder and `.test.ts`.
 *
 * **Example** (Naming a proof's file)
 *
 * ```ts
 * import { fileOf } from "./MutantPlan.rules.ts"
 *
 * fileOf("test/Shop.prove.test.ts") // => "Shop.prove"
 * ```
 *
 * @category getters
 */
export const fileOf = (path: string): string => Str.replace(".test.ts", "")(A.lastNonEmpty(Str.split("/")(path)))

/**
 * How a run names a test file in front of each of its failing tests.
 *
 * **Example** (Naming a story's file)
 *
 * ```ts
 * import { labelOf } from "./MutantPlan.rules.ts"
 *
 * labelOf("test/Draft/Shop.story.test.ts") // => "Shop"
 * ```
 *
 * @category getters
 */
export const labelOf = (path: string): string => Str.replace(".story", "")(fileOf(path))

/** The one story file a recorded story names; none when its first words name no file, or more than one. */
const storyFileOf = (input: { readonly told: string; readonly stories: ReadonlyArray<string> }): O.Option<string> => {
  const label = A.headNonEmpty(Str.split(": ")(input.told))
  const named = A.filter(input.stories, (file) => labelOf(file) === label)
  return named.length === 1 ? A.head(named) : O.none()
}

/**
 * The files on record as holding a mutant: the proof of one a rule holds, and of one a story holds the first story
 * file its record names. None when the record names no file of the package, and then only a run of every file says
 * anything of the mutant.
 *
 * **Example** (A story recorded under its file, and one recorded under a title alone)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { evidenceOf } from "./MutantPlan.rules.ts"
 * import { Mutant } from "./Mutants.schema.ts"
 *
 * const kept = (told: string) => Mutant.make({ key: "label", target: "Shop", kind: "Field", file: "src/Shop.ts",
 *   anchors: ["Sold"], until: O.none(), old: "sold", new: "sale", proof: O.some("test/Shop.prove.test.ts"),
 *   expect: "Story", trialRules: [], trialStories: [told] })
 * const stories = ["test/Shop.story.test.ts", "test/Till.story.test.ts"]
 *
 * evidenceOf({ mutant: kept("Till: a sale is labelled"), stories }) // => O.some({ proof: O.none(), stories: ["test/Till.story.test.ts"] })
 * evidenceOf({ mutant: kept("a sale is labelled"), stories }) // => O.none()
 * ```
 *
 * @category getters
 */
export const evidenceOf = (input: {
  readonly mutant: Mutant
  readonly stories: ReadonlyArray<string>
}): O.Option<GivenFiles> => {
  const { mutant, stories } = input
  return Holder.match(mutant.expect, {
    Rule: () => O.map(mutant.proof, (proof): GivenFiles => ({ proof: O.some(proof), stories: [] })),
    Story: () =>
      O.map(
        A.findFirst(mutant.trialStories, (told) => storyFileOf({ told, stories })),
        (story): GivenFiles => ({ proof: O.none(), stories: [story] })
      )
  })
}

/** What places a mutant in a part: the file that decides which unchanged copy it needs, and what it weighs. */
interface Placed {
  readonly mutant: Mutant
  readonly group: string
  readonly weight: number
}

const byGroup = Order.combine(
  Order.mapInput(Order.String, (placed: Placed) => placed.group),
  Order.mapInput(Order.String, (placed: Placed) => placed.mutant.key)
)

const heaviestFirst = Order.combine(
  Order.flip(Order.mapInput(Order.Number, (placed: Placed) => placed.weight)),
  Order.mapInput(Order.String, (placed: Placed) => placed.mutant.key)
)

const placedOf = (input: {
  readonly mutant: Mutant
  readonly stories: ReadonlyArray<string>
  readonly judge: JudgeMode
}): Placed => {
  const { mutant, stories, judge } = input
  const evidence = JudgeMode.is["evidence-first"](judge) ? evidenceOf({ mutant, stories }) : O.none<GivenFiles>()
  const alone = mutant.seconds.pipe(
    O.getOrElse(() => untimed),
    Duration.toSeconds,
    Num.max(1)
  )
  return O.match(evidence, {
    onNone: () => ({
      mutant,
      group: O.getOrElse(mutant.proof, () => ""),
      weight: alone + Duration.toSeconds(everyFileAdds)
    }),
    onSome: ({ proof, stories: files }) => ({
      mutant,
      group: A.join([...O.toArray(proof), ...files], " "),
      weight: alone
    })
  })
}

/**
 * The mutants of one part of a run, dealt by weight, the heaviest first.
 *
 * **Details**
 *
 * The mutants are put in the order of the file that judges them, so a part needs few unchanged copies, and the line of
 * their weights is cut in `total` equal lengths. A mutant is in the part its middle falls in, which is one part and
 * always the same one for the same mutants. A part can be empty, where a mutant beside it weighs more than a part.
 *
 * **Example** (Two parts, the slow mutant alone in one)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Duration from "effect/Duration"
 * import * as O from "effect/Option"
 * import { partOf } from "./MutantPlan.rules.ts"
 * import { Mutant } from "./Mutants.schema.ts"
 *
 * const timed = (key: string, seconds: number) => Mutant.make({ key, target: "Shop", kind: "Check", file: "src/Shop.ts",
 *   anchors: ["Sold"], until: O.none(), old: "sold", new: "sale", proof: O.some("test/Shop.prove.test.ts"),
 *   expect: "Rule", trialRules: ["Labelled"], trialStories: [], seconds: O.some(Duration.seconds(seconds)) })
 * const mutants = [timed("a", 5), timed("b", 5), timed("slow", 12)]
 * const keysOf = (index: number) =>
 *   A.map(partOf({ mutants, stories: [], judge: "evidence-first", part: { index, total: 2 } }), (mutant) => mutant.key)
 *
 * keysOf(1) // => ["a", "b"]
 * keysOf(2) // => ["slow"]
 * ```
 *
 * @category getters
 */
export const partOf = (input: {
  readonly mutants: ReadonlyArray<Mutant>
  readonly stories: ReadonlyArray<string>
  readonly judge: JudgeMode
  readonly part: Part
}): ReadonlyArray<Mutant> => {
  const { mutants, stories, judge, part } = input
  const line = A.sort(
    A.map(mutants, (mutant) => placedOf({ mutant, stories, judge })),
    byGroup
  )
  const length = Num.sumAll(A.map(line, (placed) => placed.weight)) / part.total
  const [, numbered] = A.mapAccum(line, 0, (before, placed) => [
    before + placed.weight,
    { placed, index: Num.min(part.total, Math.floor((before + placed.weight / 2) / length) + 1) }
  ])
  return pipe(
    numbered,
    A.filter(({ index }) => index === part.index),
    A.map(({ placed }) => placed),
    A.sort(heaviestFirst),
    A.map(({ mutant }) => mutant)
  )
}

/** A number of 1 or more written in digits alone. */
const counted = (raw: string): O.Option<number> =>
  Str.match(/^[1-9][0-9]*$/)(raw).pipe(
    O.flatMap((found) => A.get(found, 0)),
    O.flatMap(Num.parse),
    O.filter(Number.isSafeInteger)
  )

/**
 * A part as a person writes it, `<index>/<total>`; none when it is no part of that total.
 *
 * **Example** (A part, and one past the last)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { partIn } from "./MutantPlan.rules.ts"
 *
 * partIn("2/4") // => O.some({ index: 2, total: 4 })
 * partIn("5/4") // => O.none()
 * ```
 *
 * @category converting
 */
export const partIn = (raw: string): O.Option<Part> => {
  const written = Str.split("/")(Str.trim(raw))
  return written.length === 2
    ? O.all({ index: O.flatMap(A.get(written, 0), counted), total: O.flatMap(A.get(written, 1), counted) }).pipe(
        O.filter(({ index, total }) => index <= total)
      )
    : O.none()
}

/**
 * A turn as a person writes it: `<total>` for the day's own, or `<index>/<total>` to run one again.
 *
 * **Example** (The day's own turn, and a named one)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { turnIn } from "./MutantPlan.rules.ts"
 *
 * turnIn("55") // => O.some({ index: O.none(), total: 55 })
 * turnIn("7/55") // => O.some({ index: O.some(7), total: 55 })
 * ```
 *
 * @category converting
 */
export const turnIn = (raw: string): O.Option<Turn> =>
  Str.includes("/")(raw)
    ? O.map(partIn(raw), ({ index, total }) => ({ index: O.some(index), total }))
    : O.map(counted(Str.trim(raw)), (total) => ({ index: O.none(), total }))

/**
 * A night's number as a person writes it, in digits alone; none for anything else.
 *
 * **Example** (A number, and what is none)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nightIn } from "./MutantPlan.rules.ts"
 *
 * nightIn("12") // => O.some(12)
 * nightIn("1.5") // => O.none()
 * ```
 *
 * @category converting
 */
export const nightIn = (raw: string): O.Option<number> => (raw === "0" ? O.some(0) : counted(raw))

/** When a night starts, after midnight UTC: a little before the hour the nightly run is scheduled for. */
const nightStarts = Duration.hours(8)

/**
 * The night an instant belongs to, in whole days, from the time since the epoch.
 *
 * **Details**
 *
 * GitHub starts a scheduled run up to most of a day late, so a night counted from midnight would be skipped when its
 * run started after the next one, and the following date would have two. Counted from the hour of the schedule, a late
 * start is still its own night's, and so is a run that crosses midnight.
 *
 * **Example** (A run that started on time, and one that started after midnight)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { nightOf } from "./MutantPlan.rules.ts"
 *
 * nightOf(Duration.hours(24 * 5 + 9)) // => 5
 * nightOf(Duration.hours(24 * 6 + 2)) // => 5
 * ```
 *
 * @category getters
 */
export const nightOf = (sinceEpoch: Duration.Duration): number =>
  Math.floor(sinceEpoch.pipe(Duration.subtract(nightStarts), Duration.toDays))

/**
 * The part a turn runs on a day, counted in whole days: each day's is the one after the day before's, and the first
 * follows the last.
 *
 * **Example** (The day after the last part)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { partOn } from "./MutantPlan.rules.ts"
 *
 * partOn({ turn: { index: O.none(), total: 3 }, day: 5 }) // => { index: 3, total: 3 }
 * partOn({ turn: { index: O.none(), total: 3 }, day: 6 }) // => { index: 1, total: 3 }
 * ```
 *
 * @category getters
 */
export const partOn = (input: { readonly turn: Turn; readonly day: number }): Part => ({
  index: O.getOrElse(input.turn.index, () => (input.day % input.turn.total) + 1),
  total: input.turn.total
})
