/**
 * What holds for every machine, however its folders change between runs: a session that was held stays held, the order of
 * sessions and paths changes no answer, and what is remembered lets nothing out. The machines are made by chance, each
 * from its own number, so a machine that fails is made again by it.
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

import { MineOwner, Owner } from "@beep/agent-record-model/Owner"

import { Learnt } from "../src/Learnt.schema.ts"
import { machineThreads } from "../src/OwnThreads.task.ts"
import { privateModels } from "./support/ModelLines.fixture.ts"
import type { PlannedFails, PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import type { SmallWorld, Stands } from "./support/SmallWorld.fixture.ts"
import {
  isSettledBefore,
  listOf,
  onlyGrown,
  openBox,
  plantAll,
  quietWorld,
  smallWorld,
  standAs
} from "./support/SmallWorld.fixture.ts"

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

/** One session, and where each run of the same moment keeps it. */
interface Compared {
  readonly session: string
  readonly runs: {
    readonly before: Kept
    readonly now: Kept
    /** With everything in the other order. */
    readonly turned: Kept
    /** Without what earlier runs learnt. */
    readonly alone: Kept
    /** The same, by what was added since the run before alone. */
    readonly added: Kept
    /** Without what earlier runs learnt, once nothing is shut. */
    readonly seen: Kept
  }
  readonly isGrown: boolean
  /** Whether a run before found its places nobody's while they stood, so that they raise no doubt. */
  readonly isSettled: boolean
}

const isMine = Str.startsWith(`${Owner.storeName(mine)} `)

/** Whether it is the person's by what can be seen now, or was before and showed nothing else since. */
const isFound =
  (isOwn: (kept: Kept) => boolean) =>
  ({ runs, isGrown }: Compared): boolean =>
    isOwn(runs.alone) || (isOwn(runs.before) && (!isGrown || isOwn(runs.added)))

const sayIf =
  (is: boolean) =>
  (what: string): ReadonlyArray<string> =>
    is ? [what] : []

/** What must not be of one session, in words. */
const wrongOf = (one: Compared): ReadonlyArray<string> => {
  const { runs, session, isSettled } = one
  const isOwn = (kept: Kept): boolean => O.exists(R.get(kept, session), isMine)
  const isFree = isOwn(runs.now)
  const isHeldBefore = R.has(runs.before, session) && !isOwn(runs.before)
  const said = (kept: Kept) => O.getOrElse(R.get(kept, session), () => "nowhere")
  return [
    ...sayIf(isFree && isHeldBefore)(`was ${said(runs.before)} and is ${said(runs.now)}`),
    ...sayIf(said(runs.now) !== said(runs.turned))(`is ${said(runs.now)}, and ${said(runs.turned)} in the other order`),
    ...sayIf(isFree && !isSettled && !isFound(isOwn)(one))(
      `is ${said(runs.now)} with what was learnt, and ${said(runs.alone)} without it`
    ),
    ...sayIf(isOwn(runs.alone) && !isOwn(runs.seen))(
      `is ${said(runs.alone)} while a folder is shut, and ${said(runs.seen)} once it is open`
    )
  ]
}

/** Each thing about a machine that must not be: which session, and what it was before or elsewhere. */
const wrongIn = Effect.fnUntraced(function* (
  world: SmallWorld
): Effect.fn.Return<ReadonlyArray<string>, Fails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped()
  const code = `${root}/code`
  yield* Effect.addFinalizer(() => Effect.ignore(openBox(code)))
  const list = listOf({ code, list: world.list })
  const run = (at: { readonly projects: string; readonly learnt: Learnt; readonly named: (one: string) => string }) =>
    Effect.map(
      machineThreads({
        list,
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
    time
  }: {
    readonly at: Told
    readonly now: Stands
    readonly time: number
  }): Effect.fn.Return<Told, Fails, PlannedNeeds> {
    yield* standAs({ code, now, before: A.takeRight(A.take(world.times, time), 1) })
    const planted = { code, threads: world.threads, now, time }
    yield* plantAll({ ...planted, projects: `${root}/one`, named: identity, inOrder: identity })
    yield* plantAll({ ...planted, projects: `${root}/two`, named: turned, inOrder: A.reverse })
    const grown = onlyGrown(time)(world.threads)
    yield* plantAll({ ...planted, threads: grown, projects: `${root}/new`, named: identity, inOrder: identity })
    const one = yield* run({ projects: `${root}/one`, learnt: at.learnt, named: identity })
    const two = yield* run({ projects: `${root}/two`, learnt: at.other, named: turned })
    const alone = yield* run({ projects: `${root}/one`, learnt: Learnt.nothing, named: identity })
    const added = A.isReadonlyArrayEmpty(grown)
      ? alone
      : yield* run({ projects: `${root}/new`, learnt: Learnt.nothing, named: identity })
    yield* openBox(code)
    const seen = now.isShut ? yield* run({ projects: `${root}/one`, learnt: Learnt.nothing, named: identity }) : alone
    const isSettled = isSettledBefore(A.take(world.times, time))
    const runs = {
      before: at.kept,
      now: one.kept,
      turned: two.kept,
      alone: alone.kept,
      added: added.kept,
      seen: world.isHomeAbove ? seen.kept : alone.kept
    }
    const wrong = A.flatMap(world.threads, (thread) =>
      A.map(
        wrongOf({
          runs,
          session: thread.session,
          isGrown: A.some(grown, ({ session }) => session === thread.session),
          isSettled: isSettled(thread)
        }),
        (what) => `${thread.session} at ${time} ${what}`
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
    world.times,
    () => begun,
    (at, now, time) => next({ at, now, time })
  )
  return wrong
}, Effect.scoped)

/** The machines from some numbers of which something is wrong, each with all that it is. */
const wrongAmong = ({ from, count }: { readonly from: number; readonly count: number }) =>
  Effect.map(
    Effect.forEach(
      A.makeBy(count, (one) => from + one),
      Effect.fnUntraced(function* (number): Effect.fn.Return<ReadonlyArray<string>, Fails, PlannedNeeds> {
        const seed = `world ${number}`
        const world = yield* (number % 4 === 0 ? smallWorld : quietWorld).pipe(Random.withSeed(seed))
        const wrong = yield* wrongIn(world)
        return A.isReadonlyArrayEmpty(wrong) ? [] : [seed, ...wrong]
      }),
      { concurrency: 4 }
    ),
    A.flatten
  )

layer(services)("what earlier runs left, on machines made by chance", (it) => {
  it.effect(
    "holds what was held, whatever the order, and lets nothing out that a first run would hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const wrong = yield* wrongAmong({ from: 0, count: 100 })
      deepStrictEqual(wrong, [])
    }),
    120_000
  )
})
