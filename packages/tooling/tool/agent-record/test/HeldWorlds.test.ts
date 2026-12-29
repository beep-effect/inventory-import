/**
 * What holds for every machine, however its folders and its list change between runs: no session is the person's that
 * truly used another's place, one that was held stays held until a new line lets it go, and the order of sessions and
 * paths changes no answer. The machines are made by chance, each from its own number, so one that fails is made again.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Random from "effect/Random"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { OwnerList } from "@beep/agent-record-model/Owner"
import { MineOwner, Owner } from "@beep/agent-record-model/Owner"

import { Learnt } from "../src/Learnt.schema.ts"
import { machineThreads } from "../src/OwnThreads.task.ts"
import { privateModels } from "./support/ModelLines.fixture.ts"
import type { PlannedFails, PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import type { Copying, Names, SmallWorld, Stands } from "./support/SmallWorld.fixture.ts"
import {
  copiedAs,
  gitOncePerSettings,
  listOf,
  openBox,
  plantAll,
  quietWorld,
  smallWorld,
  standAs,
  wideWorld
} from "./support/SmallWorld.fixture.ts"
import { isGrownAt, reasonsAgainst } from "./support/WorldTruth.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

type Fails = PlannedFails | Effect.Error<ReturnType<typeof machineThreads>>

/** Where each thread of the machine is kept and by which rule, by the name of its session. */
type Kept = Readonly<Record<string, string>>

/** What is known after a run: what it learnt, also with everything in the other order, and what was wrong so far. */
interface Told {
  readonly learnt: Learnt
  readonly other: Learnt
  readonly kept: Kept
  readonly wrong: ReadonlyArray<string>
}

const mine = MineOwner.make({})

/** The name of the sessions in the other order. */
const turned = (session: string): string => `${Str.slice(0, 1)(session)}${9 - Number(Str.slice(1)(session))}`

/** One session, where each run of the same moment keeps it, and what the machine itself says of it. */
interface Compared {
  readonly session: string
  readonly runs: {
    readonly before: Kept
    readonly now: Kept
    /** With everything in the other order. */
    readonly turned: Kept
  }
  /** Why it cannot be the person's, by what truly stood there. */
  readonly reasons: ReadonlyArray<string>
  /** Whether the list has a line of the person's that it did not have at the run before. */
  readonly isLineNew: boolean
  /** Whether it or another session of its thread has lines that it did not have at the run before. */
  readonly isGrown: boolean
}

const isMine = Str.startsWith(`${Owner.storeName(mine)} `)
const isClients = Str.startsWith("client-")

const sayIf =
  (is: boolean) =>
  (what: string): ReadonlyArray<string> =>
    is ? [what] : []

/** Whether it may have another owner than before: by a new line of the list, or by what most of its lines ran in alone. */
const mayChange = ({ runs, session, isLineNew, isGrown }: Compared): boolean =>
  isLineNew || (isGrown && O.exists(R.get(runs.before, session), Str.endsWith(" NoOwner")))

/** What must not be of one session, in words. */
const wrongOf = (compared: Compared): ReadonlyArray<string> => {
  const { runs, session, reasons, isLineNew } = compared
  const [before, now, other] = [R.get(runs.before, session), R.get(runs.now, session), R.get(runs.turned, session)]
  const said = O.getOrElse(() => "nowhere")
  const isFree = O.exists(now, isMine)
  const isHeldBefore = O.exists(before, (kept) => !isMine(kept))
  // A session whose file was deleted is nowhere.
  const isLost = O.exists(before, isClients) && !isFree && O.exists(now, (kept) => !isClients(kept))
  const change = `was ${said(before)} and is ${said(now)}`
  return [
    ...sayIf(isFree && A.isReadonlyArrayNonEmpty(reasons))(`is ${said(now)}, though ${A.join(reasons, "; ")}`),
    ...sayIf(isFree && isHeldBefore && !mayChange(compared))(`${change} without a new line of the person's`),
    ...sayIf(isLost && !isLineNew)(change),
    ...sayIf(said(now) !== said(other))(`is ${said(now)}, and ${said(other)} in the other order`)
  ]
}

const listsNew = ({ names, before }: { readonly names: Names; readonly before: Names }): boolean =>
  A.some(names.mineFolders, (one) => !A.contains(before.mineFolders, one))

/** Each thing about a machine that must not be: which session, and what it was before or elsewhere. */
const wrongIn = Effect.fnUntraced(function* (
  world: SmallWorld
): Effect.fn.Return<ReadonlyArray<string>, Fails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped()
  const code = `${root}/code`
  yield* Effect.addFinalizer(() => Effect.ignore(openBox(code)))
  const againstAt = reasonsAgainst(world)
  const grownAt = isGrownAt(world)
  const run = (at: {
    readonly list: OwnerList
    readonly projects: string
    readonly learnt: Learnt
    readonly named: (one: string) => string
  }) =>
    Effect.map(
      machineThreads({
        list: at.list,
        home: world.isHomeAbove ? code : "/work",
        models: privateModels,
        chosen: [at.projects],
        learnt: at.learnt
      }),
      ({ threads, learnt }) => ({
        learnt,
        kept: R.fromEntries(
          A.flatMap(threads, ({ parts, placement: { owner, rule } }) =>
            A.map(parts, ({ session }) => [at.named(session), `${Owner.storeName(owner)} ${rule}`] as const)
          )
        )
      })
    )
  const next = Effect.fnUntraced(function* ({
    at,
    now,
    names,
    time
  }: {
    readonly at: Told
    readonly now: Stands
    readonly names: Names
    readonly time: number
  }): Effect.fn.Return<Told, Fails, PlannedNeeds> {
    yield* standAs({ code, now, before: A.takeRight(A.take(world.times, time), 1) })
    const planted = { code, threads: world.threads, copying: world.copying, now, time }
    yield* plantAll({ ...planted, projects: `${root}/one`, named: identity, inOrder: identity })
    yield* plantAll({ ...planted, projects: `${root}/two`, named: turned, inOrder: A.reverse })
    const list = listOf({ code, names })
    const one = yield* run({ list, projects: `${root}/one`, learnt: at.learnt, named: identity })
    const two = yield* run({ list, projects: `${root}/two`, learnt: at.other, named: turned })
    const isLineNew = A.some(A.take(A.drop(world.lists, time - 1), 1), (before) => listsNew({ names, before }))
    const wrong = A.flatMap(world.threads, ({ session }) =>
      A.map(
        wrongOf({
          session,
          runs: { before: at.kept, now: one.kept, turned: two.kept },
          reasons: againstAt({ session, time }),
          isLineNew: time > 0 && isLineNew,
          isGrown: grownAt({ session, time })
        }),
        (what) => `${session} at ${time} ${what}`
      )
    )
    // The code is another at every second run, so that what was read is judged anew.
    const kept = (learnt: Learnt) =>
      Learnt.FromJson.encodeEffect(
        time === 0 ? Learnt.make(Struct.assign(learnt, { judgedBy: O.some("other code") })) : learnt
      ).pipe(Effect.flatMap(Learnt.FromJson.decodeEffect))
    return {
      learnt: yield* kept(one.learnt),
      other: yield* kept(two.learnt),
      kept: one.kept,
      wrong: [...at.wrong, ...wrong]
    }
  })
  const begun: Told = { learnt: Learnt.nothing, other: Learnt.nothing, kept: {}, wrong: [] }
  const { wrong } = yield* Effect.reduce(
    A.zip(world.times, world.lists),
    () => begun,
    (at, [now, names], time) => next({ at, now, names, time })
  )
  return wrong
}, Effect.scoped)

/** The numbers of the machines that showed a mistake in the rules once, or show one of those the rules guard against. */
const telling = [
  67, 69, 73, 85, 87, 90, 300, 305, 367, 419, 2268, 2520, 3188, 4157, 5675, 14959, 16184, 16188, 22656, 23349, 24020,
  24664, 25732, 41989, 62084
]

/** The same of the machines with more on them. */
const tellingWide = [
  40350, 40425, 40457, 40619, 40724, 40802, 40990, 41002, 41180, 41557, 41608, 41968, 51928, 51940, 63073
]

/** Those with a fork that repeats lines, where a line that is counted twice makes the thread the person's. */
const tellingTwice = [15, 19, 50, 84, 133, 158]
const tellingAnew = [18, 41, 72, 101, 149]

/** The machine of a number, and the one with more on it. */
const narrow = (number: number) => ({ seed: `world ${number}`, made: number % 4 === 0 ? smallWorld : quietWorld })
const wide = (number: number) => ({ seed: `wide ${number}`, made: wideWorld })
/** A machine where a fork's file holds the lines of its source twice, or holds most of them under new identifiers. */
const copied = (copying: Copying) => (number: number) => ({
  seed: `world ${number}`,
  made: copiedAs(copying)
})

/** The machines of which something is wrong, each with all that it is. */
const wrongAmong = (machines: ReadonlyArray<ReturnType<typeof narrow>>) =>
  Effect.map(
    Effect.forEach(
      machines,
      Effect.fnUntraced(function* ({ seed, made }): Effect.fn.Return<ReadonlyArray<string>, Fails, PlannedNeeds> {
        const world = yield* made.pipe(Random.withSeed(seed))
        const wrong = yield* wrongIn(world)
        return A.isReadonlyArrayEmpty(wrong) ? [] : [seed, ...wrong]
      }),
      { concurrency: 4 }
    ),
    A.flatten
  )

layer(services)("what earlier runs left, on machines made by chance", (it) => {
  it.effect(
    "take no session of another owner's, and give the same answer whatever the order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const wrong = yield* wrongAmong([
        ...A.map([...A.range(0, 39), ...telling], narrow),
        ...A.map([...A.range(0, 39), ...tellingWide], wide),
        ...A.map(tellingTwice, copied("Twice")),
        ...A.map(tellingAnew, copied("Anew"))
      ]).pipe(Effect.provideServiceEffect(ChildProcessSpawner.ChildProcessSpawner, gitOncePerSettings))
      deepStrictEqual(wrong, [])
    }),
    120_000
  )
})
