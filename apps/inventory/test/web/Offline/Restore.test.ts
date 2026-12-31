/**
 * How the page settles what became of a file when the worker answers late, or another tab writes between two reads.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { afterEach, vi } from "vitest"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Command, Draft, Reply } from "@inventory/catalog-local/Draft"

import type { Restored } from "../../../src/web/Offline/Files.browser.ts"
import type { Operation, Saved } from "../../../src/web/Offline/Owner.browser.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { openDevice } from "../support/device.ts"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>
/** What the worker says to one read, from the draft of the first save it was sent. */
type Answer = (staged: O.Option<Draft>) => Effect.Effect<O.Option<Draft>, OfflineRefusal>

const late = Effect.fail(OfflineRefusal.make({ reason: "Busy" }))
const nothing: Answer = () => Effect.succeedNone

/** A worker that answers each read with the next of these, and gives a first save no answer in time. */
const worker = (input: {
  readonly device: Device
  readonly answers: ReadonlyArray<Answer>
  /** Whether a first save that is sent once more is answered in time. */
  readonly savesAgain?: true
}) => {
  const stages = MutableRef.make<ReadonlyArray<string>>([])
  const reads = MutableRef.make(0)
  const staged = MutableRef.make(O.none<Draft>())
  const { enrollment } = O.getOrThrow(input.device.row())
  const uuid = SecureRandom.uuidV4Unsafe
  const saved = (draft: O.Option<Draft>): Saved =>
    Reply.cases.Saved.make({
      enrollment,
      owner: uuid(),
      tab: uuid(),
      id: uuid(),
      draft,
      sharing: O.none(),
      kept: O.none()
    })
  // Lazy as the page's own send is, so that a retry asks again.
  const send = Effect.fnUntraced(function* ({ command, id }: Operation): Effect.fn.Return<Saved, OfflineRefusal> {
    if (Command.guards.Stage(command)) {
      const { source } = command
      MutableRef.set(staged, O.some(Draft.make({ source, reviewing: false, revision: 0, pending: [], redo: [] })))
      MutableRef.update(stages, A.append(id))
      if (input.savesAgain !== true || MutableRef.get(stages).length === 1) return yield* late
      return staged.pipe(MutableRef.get, saved)
    }
    const read = MutableRef.getAndUpdate(reads, Num.increment)
    const answer = pipe(input.answers, A.get(read), O.getOrThrow)
    return yield* staged.pipe(MutableRef.get, answer, Effect.map(saved))
  })
  return { owner: { send }, reads, stages }
}

/** Opens what the browser keeps, or this file, with the page's own code on the device that is open now. */
const opens = Effect.fnUntraced(function* (input: {
  readonly owner: ReturnType<typeof worker>["owner"]
  readonly file: O.Option<File>
}): Effect.fn.Return<Restored, OfflineRefusal | FileProblem> {
  vi.resetModules()
  const { authorize } = yield* Effect.promise(() => import("../../../src/web/Offline/Permission.browser.ts"))
  const { restore } = yield* Effect.promise(() => import("../../../src/web/Offline/Files.browser.ts"))
  const access = yield* authorize({ expected: O.none(), write: false })
  return yield* restore({ ...input, access, sheet: O.none(), progress: () => undefined })
})

// Breaks when a first save without an answer counts as refused: the file would go while its rows are being saved.
it.live(
  "waits for a first save that outlasts the wait for its reply",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | FileProblem> {
    const device = yield* openDevice({ empty: true })
    const { owner, reads } = worker({ device, answers: [nothing, () => late, () => late, Effect.succeed] })
    const restored = yield* opens({ owner, file: O.some(new File(["sku\nA-1\n"], "yard.csv")) })
    expect([O.isSome(restored.draft), MutableRef.get(reads), device.erased]).toEqual([true, 4, []])
    expect(O.exists(device.row(), ({ revision }) => O.contains(revision, 0))).toBe(true)
  })
)

// Breaks when one read is believed: a draft another tab was just saving would be called cleared.
it.live(
  "asks the database again before it says that a draft was cleared",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | FileProblem> {
    const device = yield* openDevice()
    const kept = MutableRef.get(device.draft)
    const { owner, reads } = worker({ device, answers: [nothing, () => Effect.succeed(kept)] })
    const restored = yield* opens({ owner, file: O.none() })
    expect([restored.draft, restored.asks, MutableRef.get(reads)]).toEqual([kept, O.none(), 2])
  })
)

const yard = () => O.some(new File(["sku\nA-1\n"], "yard.csv"))
/** The ids under which the first save went out. The worker carries out one id once. */
const sentAs = ({ stages }: ReturnType<typeof worker>) => {
  const ids = MutableRef.get(stages)
  return { times: ids.length, ids: HashSet.size(HashSet.fromIterable(ids)) }
}

// Breaks when a save that was refused after the wait locks the page, or is tried for ever: the file would block it.
it.live(
  "lets the file go when a late first save saved nothing, twice",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Restored> {
    const device = yield* openDevice({ empty: true })
    const busy = worker({ device, answers: [nothing, nothing, nothing] })
    const problem = yield* opens({ owner: busy.owner, file: yard() }).pipe(Effect.flip)
    expect(problem).toMatchObject({ kind: "Incomplete", todo: "Free some space, then choose the file again." })
    expect([sentAs(busy), device.erased.length]).toEqual([{ times: 2, ids: 1 }, 1])
    expect(O.exists(device.row(), ({ file }) => O.isNone(file))).toBe(true)
  })
)

// Breaks when the second try is left out: a long file would be let go although it fits.
it.live(
  "keeps the draft of a late first save that is saved at the second try",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | FileProblem> {
    const device = yield* openDevice({ empty: true })
    const slow = worker({ device, answers: [nothing, nothing], savesAgain: true })
    const restored = yield* opens({ owner: slow.owner, file: yard() })
    expect([O.isSome(restored.draft), sentAs(slow), device.erased]).toEqual([true, { times: 2, ids: 1 }, []])
  })
)
