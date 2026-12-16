/**
 * `orchestrator who`, `claim`, `renew`, `release`, `handover` and `register`: read the role's record on `origin`,
 * decide by the rules, and write one commit on the ref's tip.
 *
 * **Details**
 *
 * The session asking is found as the provenance footer finds it (`detectSession`), so the record names a session the
 * same way a pull request does. A refusal, a write another session beat, and a store that could not be reached are
 * each one finding, printed to standard error; a beaten write reads the record that won and is refused naming its
 * holder.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { detectSession } from "../Pr/Session.task.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"
import type { UnitChange, UnitDraft } from "./Register.rules.ts"
import { addUnit, convertUnit, listUnits, retireUnit } from "./Register.rules.ts"
import { StaleTip } from "./Role.errors.ts"
import {
  afterStale,
  claim,
  handover,
  isDelegatedThread,
  lapsesAt,
  release,
  renew,
  successor,
  whoHolds
} from "./Role.rules.ts"
import type { RegisterUnitId, RoleRecord } from "./Role.schema.ts"
import { MachineName, RoleFinding, RoleHolder } from "./Role.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"

/**
 * The machine this runs on, as `uname -n` prints it; `unknown` when it cannot be read.
 *
 * @category programs
 */
export const machineName = Effect.fn("Orchestrator.machine")(function* (): Effect.fn.Return<MachineName, never, Repo> {
  const repo = yield* Repo
  const answer = yield* Effect.option(repo.run("uname", ["-n"]))
  const said = O.flatMap(answer, (done) => (done.code === 0 ? O.some(Str.trim(done.stdout)) : O.none()))
  return said.pipe(
    O.flatMap(S.decodeOption(MachineName)),
    O.getOrElse(() => "unknown")
  )
})

/** The session running the command, and its machine. */
const me = Effect.fn("Orchestrator.me")(function* (): Effect.fn.Return<RoleHolder, never, Repo | SessionSources> {
  const detected = yield* detectSession
  const machine = yield* machineName()
  return RoleHolder.make({ session: detected.facts, machine })
})

/** What a reading command is given: the record as `origin` holds it, if any, and now. */
type Seen = {
  readonly current: O.Option<RoleRecord>
  readonly now: DateTime.Utc
}

/** Read the record and say what it holds; a store that could not be reached is one finding. */
const reading = Effect.fn("Orchestrator.reading")(function* (
  say: (seen: Seen) => ReadonlyArray<RoleFinding>
): Effect.fn.Return<ReadonlyArray<RoleFinding>, never, RoleStore> {
  const store = yield* RoleStore
  const tip = yield* Effect.result(store.read)
  if (Result.isFailure(tip)) return A.of(RoleFinding.cases.StoreFailed.make({ said: tip.failure.said }))
  const now = yield* DateTime.now
  return say({ current: tip.success.record, now })
})

/**
 * `orchestrator who`: who holds the role now, as `origin` holds the record.
 *
 * @category programs
 */
export const orchestratorWho = Effect.fn("Orchestrator.who")(function* (): Effect.fn.Return<
  ReadonlyArray<RoleFinding>,
  never,
  RoleStore
> {
  return yield* reading((seen) => seen.current.pipe(whoHolds(seen.now), A.of))
})

/** One write of the role: what the rules decide, what is said when it lands, and the commit's verb. */
type Act = {
  readonly decide: typeof claim
  readonly landed: (record: RoleRecord) => RoleFinding
  readonly verb: string
}

/** Read the tip, decide, and write one commit on it; each failure is one finding. */
const act = Effect.fn("Orchestrator.act")(function* (
  how: Act
): Effect.fn.Return<ReadonlyArray<RoleFinding>, never, RoleStore | Repo | SessionSources> {
  // Provenance can resolve to the parent or fall back to the child. Check the caller before either outcome.
  const caller = yield* Config.option(Config.schema(S.String, "T3CODE_THREAD_ID")).pipe(
    Effect.orElseSucceed(() => O.none<string>())
  )
  if (O.exists(caller, isDelegatedThread)) return A.of(RoleFinding.cases.DelegatedThread.make({}))
  const store = yield* RoleStore
  const tip = yield* Effect.result(store.read)
  if (Result.isFailure(tip)) return A.of(RoleFinding.cases.StoreFailed.make({ said: tip.failure.said }))
  const asking = yield* me()
  const now = yield* DateTime.now
  const decided = how.decide({ current: tip.success.record, me: asking, now })
  if (Result.isFailure(decided)) return A.of(decided.failure)
  const record = decided.success
  const written = yield* Effect.result(
    store.write({
      expected: tip.success,
      record,
      message: `orchestrator ${how.verb}: generation ${record.generation} on ${record.holder.machine}`
    })
  )
  if (Result.isSuccess(written)) return A.of(how.landed(record))
  if (!StaleTip.is(written.failure)) return A.of(RoleFinding.cases.StoreFailed.make({ said: written.failure.said }))
  const landed = yield* Effect.result(store.read)
  if (Result.isFailure(landed)) return A.of(RoleFinding.cases.StaleTip.make({}))
  return A.of(afterStale({ decide: how.decide, current: landed.success.record, me: asking, now }))
})

/**
 * `orchestrator claim`: hold the role, when it is empty, released or lapsed; the holder's own claim renews it.
 *
 * @category programs
 */
export const orchestratorClaim = act({
  decide: claim,
  landed: (record) =>
    RoleFinding.cases.Claimed.make({
      generation: record.generation,
      holder: record.holder,
      lapsesAt: lapsesAt(record)
    }),
  verb: "claim"
})

/**
 * `orchestrator renew`: the holder renews its lease.
 *
 * @category programs
 */
export const orchestratorRenew = act({
  decide: renew,
  landed: (record) => RoleFinding.cases.Renewed.make({ generation: record.generation, lapsesAt: lapsesAt(record) }),
  verb: "renew"
})

/**
 * `orchestrator release`: the holder lets the role go.
 *
 * @category programs
 */
export const orchestratorRelease = act({
  decide: release,
  landed: (record) => RoleFinding.cases.LetGo.make({ generation: record.generation }),
  verb: "release"
})

/**
 * `orchestrator handover --to <thread>`: the holder writes its successor as the next generation, which the successor
 * then claims.
 *
 * @category programs
 */
export const orchestratorHandover = (named: {
  readonly thread: string
  readonly machine: string
}): Effect.Effect<ReadonlyArray<RoleFinding>, never, RoleStore | Repo | SessionSources> =>
  act({
    decide: (ask) => handover({ current: ask.current, me: ask.me, now: ask.now, to: successor(named) }),
    landed: (record) =>
      RoleFinding.cases.HandedOver.make({
        generation: record.generation,
        holder: record.holder,
        lapsesAt: lapsesAt(record)
      }),
    verb: "handover"
  })

/**
 * `orchestrator register list`: the units the role coordinates that no pull request names, as `origin` holds the
 * record. Anyone may read it.
 *
 * @category programs
 */
export const orchestratorRegisterList = Effect.fn("Orchestrator.registerList")(function* (): Effect.fn.Return<
  ReadonlyArray<RoleFinding>,
  never,
  RoleStore
> {
  return yield* reading((seen) => listUnits(seen.current))
})

/**
 * `orchestrator register add`: the holder adds a unit, with its orphan plan, in one commit on the tip read.
 *
 * @category programs
 */
export const orchestratorRegisterAdd = (
  unit: UnitDraft
): Effect.Effect<ReadonlyArray<RoleFinding>, never, RoleStore | Repo | SessionSources> =>
  act({
    decide: (ask) => addUnit({ current: ask.current, me: ask.me, now: ask.now, unit }),
    landed: (record) => RoleFinding.cases.UnitAdded.make({ generation: record.generation, id: unit.id }),
    verb: `register add ${unit.id}`
  })

/**
 * `orchestrator register retire`: the holder takes a unit out of the register, in one commit on the tip read.
 *
 * @category programs
 */
export const orchestratorRegisterRetire = (
  id: RegisterUnitId
): Effect.Effect<ReadonlyArray<RoleFinding>, never, RoleStore | Repo | SessionSources> =>
  act({
    decide: (ask) => retireUnit({ current: ask.current, me: ask.me, now: ask.now, id }),
    landed: (record) => RoleFinding.cases.UnitRetired.make({ generation: record.generation, id }),
    verb: `register retire ${id}`
  })

/**
 * `orchestrator register convert`: the holder changes where a unit is reached, where it stands or its orphan plan,
 * in one commit on the tip read.
 *
 * @category programs
 */
export const orchestratorRegisterConvert = (
  change: UnitChange
): Effect.Effect<ReadonlyArray<RoleFinding>, never, RoleStore | Repo | SessionSources> =>
  act({
    decide: (ask) => convertUnit({ current: ask.current, me: ask.me, now: ask.now, change }),
    landed: (record) => RoleFinding.cases.UnitConverted.make({ generation: record.generation, id: change.id }),
    verb: `register convert ${change.id}`
  })
