/**
 * The sender on the browser's own database: a reply lost at each request, a worker that ends after each save, an older
 * worker that hears its answer late, a full disk, and no request before the person shares.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as Tracer from "effect/Tracer"
import * as TestClock from "effect/testing/TestClock"

import { DatabaseFailure } from "@beep/pglite/Database"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { Command, SharingCommand } from "@inventory/catalog-local/Draft"

import type { DraftDeliveryShape } from "../src/internal/draftDelivery.ts"
import { DeliveryStopped, DraftDelivery } from "../src/internal/draftDelivery.ts"
import type { Fate } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer } from "../src/internal/draftDeliveryMemory.ts"
import { keepSending, sendOnce } from "../src/internal/draftSender.ts"
import { row } from "./deliveredDraft.ts"
import { until } from "./feedServer.ts"
import { otherSource, runDraft } from "./savedDraft.ts"
import type { Device, Failure } from "./sharedDevice.ts"
import {
  allowed,
  choicesNow,
  device,
  fillsDisk,
  inImport,
  letsGo,
  onDevice,
  reads,
  sends,
  shares,
  sharingNow,
  stages,
  types
} from "./sharedDevice.ts"

const settled = { kind: "Rested", why: "Settled" }
const gone = { kind: "Gone" }
const unsaved = DatabaseFailure.make({ during: "Transaction" })

/** Shares a file with two choices, which takes seven requests and six saves. Answers the ids of the choices. */
const sharesTwo = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<Uuid>, Failure, Device> {
  yield* stages()
  const first = yield* types({ field: "name", value: "Walnut" })
  const second = yield* types({ field: "unitCost", value: "40" })
  yield* shares
  return [first, second]
})

/** A new worker brings the draft to its end: one import, and each choice recorded in it once and under one id. */
const settlesOnce = Effect.fnUntraced(function* (ids: ReadonlyArray<Uuid>): Effect.fn.Return<void, Failure, Device> {
  yield* sends([]).pipe(Effect.map(reads(settled)))
  const server = yield* DeliveryServer
  const { accepted, heard } = yield* server.state
  expect(accepted).toEqual(ids)
  const sentAs = A.dedupe(A.map(heard, ({ step, sent }) => `${step} ${sent.id}`))
  expect(sentAs, "every copy of a choice goes out under one id").toHaveLength(ids.length)
  yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut", unitCost: "40" } }])))
  yield* choicesNow.pipe(Effect.map(reads(A.map(ids, (id) => [id, "Accepted"]))))
})

/** The device lets the draft go and the server forgets it, so the next case starts from nothing. */
const startsOver = Effect.gen(function* () {
  yield* letsGo
  const server = yield* DeliveryServer
  yield* server.change((state) => ({
    ...state,
    attempts: HashMap.empty(),
    imports: HashMap.empty(),
    past: [],
    accepted: [],
    heard: []
  }))
})

/** How many uploads the server was ever asked for. */
const uploads = Effect.gen(function* () {
  const server = yield* DeliveryServer
  const { attempts } = yield* server.state
  return HashMap.size(attempts)
})

const lost: ReadonlyArray<Fate> = ["LostRequest", "LostReply", "Late", "Repeated"]

describe("a request that goes wrong", () => {
  // Breaks when a request goes out before it is saved, or the next worker asks under another key or id.
  it.effect.each(lost)("%s: at any of the seven, the next worker settles the draft once", (fate) =>
    onDevice(
      Effect.forEach(
        A.range(0, 6),
        Effect.fnUntraced(function* (before): Effect.fn.Return<void, Failure, Device> {
          const ids = yield* sharesTwo()
          yield* sends([...A.replicate<Fate>("Answered", before), fate])
          yield* settlesOnce(ids)
          yield* startsOver
        }),
        { concurrency: 1, discard: true }
      )
    )
  )
})

describe("a worker that ends", () => {
  // Breaks when a step is told before it is saved, or a choice that was sent is taken for one that never was.
  it.effect("after any of the six saves, leaves a draft the next one settles once", () =>
    onDevice(
      Effect.forEach(
        A.range(1, 6),
        Effect.fnUntraced(function* (last): Effect.fn.Return<void, Failure, Device> {
          const ids = yield* sharesTwo()
          const saves = yield* Ref.make(0)
          const services = yield* Effect.context<Device>()
          const saved: typeof allowed.saved = (told) =>
            sharingNow.pipe(
              Effect.map(reads(told)),
              Effect.andThen(Ref.updateAndGet(saves, Num.increment)),
              Effect.flatMap((count) => (count === last ? Effect.interrupt : Effect.void)),
              Effect.provideContext(services),
              Effect.orDie
            )
          const ended = yield* sendOnce({ ...allowed, saved }).pipe(Effect.exit)
          expect(Exit.hasInterrupts(ended), `it ended after save ${last}`).toBe(true)
          yield* settlesOnce(ids)
          yield* startsOver
        }),
        { concurrency: 1, discard: true }
      )
    )
  )

  // Breaks when a run does not take the draft for itself, so that a worker that lost it still writes.
  it.effect("has its late answer dropped once another worker has the draft", () =>
    onDevice(
      Effect.gen(function* () {
        const ids = yield* sharesTwo()
        const server = yield* DraftDelivery
        const asked = yield* Deferred.make<void>()
        const answer = yield* Deferred.make<never, DeliveryStopped>()
        const begin: DraftDeliveryShape["begin"] = () =>
          Effect.andThen(Deferred.succeed(asked, undefined), Deferred.await(answer))
        const older = yield* sendOnce(allowed).pipe(
          Effect.provideService(DraftDelivery, DraftDelivery.of({ ...server, begin })),
          Effect.forkScoped
        )
        yield* Deferred.await(asked)
        yield* settlesOnce(ids)
        const before = yield* sharingNow
        yield* Deferred.fail(answer, DeliveryStopped.make({ why: "NotPermitted" }))
        yield* Fiber.join(older).pipe(Effect.map(reads(gone)))
        yield* sharingNow.pipe(Effect.map(reads(before)))
      }).pipe(Effect.scoped)
    )
  )
})

describe("a save that fails", () => {
  // Breaks when a run asks the server before the database has taken a save.
  it.effect("sends nothing while the disk is full", () =>
    onDevice(
      Effect.gen(function* () {
        const ids = yield* sharesTwo()
        yield* fillsDisk(true)
        yield* Effect.isFailure(sends([])).pipe(Effect.map(reads(true)))
        yield* uploads.pipe(Effect.map(reads(0)))
        yield* fillsDisk(false)
        yield* settlesOnce(ids)
      })
    )
  )

  // Breaks when a choice goes out although the save that says so failed.
  it.effect("stops the sender in the middle, with the unsaved choice unsent", () =>
    onDevice(
      Effect.gen(function* () {
        const ids = yield* sharesTwo()
        const services = yield* Effect.context<Device>()
        const saved: typeof allowed.saved = ({ sharing }) =>
          SharingState.guards.Shared(sharing.state)
            ? fillsDisk(true).pipe(Effect.provideContext(services), Effect.orDie, Effect.asVoid)
            : Effect.void
        const ended = yield* sendOnce({ ...allowed, saved }).pipe(Effect.result)
        assertFailure(ended, unsaved)
        const server = yield* DeliveryServer
        const { heard } = yield* server.state
        expect(heard).toEqual([])
        yield* choicesNow.pipe(Effect.map(reads(A.map(ids, (id) => [id, "Unsent"]))))
        yield* fillsDisk(false)
        yield* settlesOnce(ids)
      })
    )
  )
})

describe("a draft that is not to be sent", () => {
  // Breaks when the sender takes a private draft for a shared one.
  it.effect("asks the server nothing while it is private", () =>
    onDevice(
      Effect.gen(function* () {
        yield* sends([]).pipe(Effect.map(reads(gone)))
        yield* stages()
        yield* types({ field: "name", value: "Walnut" })
        yield* sends([]).pipe(Effect.map(reads(gone)))
        yield* uploads.pipe(Effect.map(reads(0)))
      })
    )
  )

  // Breaks when the page is not asked again before a request, or its refusal settles something.
  it.effect("asks the server nothing once the page no longer lets this member send", () =>
    onDevice(
      Effect.gen(function* () {
        const ids = yield* sharesTwo()
        const check = (write: boolean) => (write ? Effect.fail(unsaved) : Effect.void)
        yield* sendOnce({ ...allowed, check }).pipe(Effect.map(reads({ kind: "Stopped", why: "NoAnswer" })))
        yield* uploads.pipe(Effect.map(reads(0)))
        yield* settlesOnce(ids)
      })
    )
  )

  // Breaks when an answer is saved for a page that no longer lets this member read, or when the choice is then taken
  // for one that never went out.
  it.effect("keeps a choice as sent when the role is lost while its request is under way", () =>
    onDevice(
      Effect.gen(function* () {
        const ids = yield* sharesTwo()
        const server = yield* DraftDelivery
        const granted = yield* Ref.make(true)
        const check = () =>
          granted.pipe(
            Ref.get,
            Effect.flatMap((may) => (may ? Effect.void : Effect.fail(unsaved)))
          )
        const send: DraftDeliveryShape["send"] = (command) => Effect.tap(server.send(command), Ref.set(granted, false))
        const ended = yield* sendOnce({ ...allowed, check }).pipe(
          Effect.provideService(DraftDelivery, DraftDelivery.of({ ...server, send })),
          Effect.result
        )
        assertFailure(ended, unsaved)
        const kinds = Effect.map(
          choicesNow,
          A.map(([, kind]) => kind)
        )
        yield* kinds.pipe(Effect.map(reads(["Sent", "Unsent"])))
        // The recheck answered viewer: this browser may read the draft, and not send it.
        const viewer = (write: boolean) => (write ? Effect.fail(unsaved) : Effect.void)
        yield* sendOnce({ ...allowed, check: viewer })
        yield* kinds.pipe(Effect.map(reads(["Sent", "Unsent"])))
        yield* settlesOnce(ids)
      })
    )
  )
})

describe("the sender that keeps going", () => {
  // Reading the database lets a request that is due go out, and the sender reach its next pause.
  // Without the yield these reads keep the database to themselves, and the sender never gets its turn.
  const turns = device.pipe(Effect.tap(Effect.yieldNow), Effect.repeat({ times: 10 }), Effect.asVoid)

  // Breaks when the sender asks before the person shares, asks again without a pause, or gives up.
  it.effect("waits for the person, and asks again after a pause that doubles", () =>
    onDevice(
      Effect.gen(function* () {
        const server = yield* DraftDelivery
        const asked = yield* Ref.make(0)
        const begin: DraftDeliveryShape["begin"] = () =>
          Ref.update(asked, Num.increment).pipe(Effect.andThen(Effect.fail(DeliveryStopped.make({ why: "NoAnswer" }))))
        const wake = yield* Queue.sliding<void>(1)
        yield* keepSending({ ...allowed, wake }).pipe(
          Effect.provideService(DraftDelivery, DraftDelivery.of({ ...server, begin })),
          Effect.forkScoped
        )
        const asksAfter = Effect.fnUntraced(function* (input: {
          readonly seconds: number
          readonly count: number
        }): Effect.fn.Return<void, Failure, Device> {
          yield* TestClock.adjust(`${input.seconds} seconds`)
          yield* turns
          yield* Ref.get(asked).pipe(Effect.map(reads(input.count)))
        })
        yield* stages()
        yield* asksAfter({ seconds: 600, count: 0 })
        yield* shares
        yield* Queue.offer(wake, undefined)
        const asks = turns.pipe(Effect.andThen(Ref.get(asked)))
        yield* until({ look: asks, wanted: (count) => count > 0 })
        yield* asksAfter({ seconds: 0, count: 1 })
        yield* asksAfter({ seconds: 1, count: 2 })
        yield* asksAfter({ seconds: 1, count: 2 })
        yield* asksAfter({ seconds: 1, count: 3 })
      }).pipe(Effect.scoped)
    )
  )

  // Breaks when each press makes the sender read the whole file again, which can be tens of thousands of rows.
  it.effect("reads the file once for all its runs", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        yield* shares
        const wake = yield* Queue.sliding<void>(1)
        const opened = yield* Ref.make<ReadonlyArray<string>>([])
        const services = yield* Effect.context<never>()
        const tracer = Tracer.make({
          span: (options) => {
            opened.pipe(Ref.update(A.append(options.name)), Effect.runSyncWith(services))
            return new Tracer.NativeSpan(options)
          }
        })
        yield* keepSending({ ...allowed, wake }).pipe(Effect.withTracer(tracer), Effect.forkScoped)
        const server = yield* DeliveryServer
        const sendsOne = Effect.fnUntraced(function* (input: {
          readonly value: string
          readonly count: number
        }): Effect.fn.Return<void, Failure, Device> {
          yield* types({ field: "name", value: input.value })
          yield* Queue.offer(wake, undefined)
          const accepted = turns.pipe(
            Effect.andThen(server.state),
            Effect.map((state) => state.accepted.length)
          )
          yield* until({ look: accepted, wanted: (count) => count === input.count })
          yield* turns
        })
        yield* sendsOne({ value: "Walnut", count: 1 })
        yield* sendsOne({ value: "Birch", count: 2 })
        const names = yield* Ref.get(opened)
        const timesOf = (name: string) => A.length(A.filter(names, (one) => one === name))
        expect(timesOf("DraftRecord.open"), "each press began a run").toBeGreaterThan(1)
        expect(timesOf("PrivateDraft.readSource")).toBe(1)
      }).pipe(Effect.scoped)
    )
  )

  // Breaks when a new press does not wake the sender, or a choice made during a run is left behind.
  it.effect("sends each new choice as soon as it is made", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        yield* shares
        const wake = yield* Queue.sliding<void>(1)
        yield* keepSending({ ...allowed, wake }).pipe(Effect.forkScoped)
        const first = yield* types({ field: "name", value: "Walnut" })
        yield* Queue.offer(wake, undefined)
        const second = yield* types({ field: "unitCost", value: "40" })
        yield* Queue.offer(wake, undefined)
        const server = yield* DeliveryServer
        const states = turns.pipe(Effect.andThen(server.state))
        const hasAccepted = Effect.fnUntraced(function* (
          ids: ReadonlyArray<Uuid>
        ): Effect.fn.Return<void, Failure, Device> {
          const { accepted } = yield* states.pipe(
            Effect.repeat({ until: (state) => A.length(state.accepted) === ids.length, times: 50 })
          )
          expect(accepted).toEqual(ids)
        })
        yield* hasAccepted([first, second])
        // The sender now rests, and only the next press can wake it.
        yield* turns
        const third = yield* types({ field: "quantityOnHand", value: "7" })
        yield* Queue.offer(wake, undefined)
        yield* hasAccepted([first, second, third])
      }).pipe(Effect.scoped)
    )
  )

  // Breaks when the file kept from run to run is used without asking whose it is: the second import gets the first file.
  it.effect("reads the second file when one draft was let go for another without a run between", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        yield* shares
        const wake = yield* Queue.sliding<void>(1)
        yield* keepSending({ ...allowed, wake }).pipe(Effect.forkScoped)
        const server = yield* DeliveryServer
        const names = Effect.map(server.state, ({ attempts }) =>
          attempts.pipe(
            HashMap.toValues,
            A.flatMap(({ pieces }) => HashMap.toValues(pieces)),
            A.flatMap(({ rows }) => rows),
            A.map(({ cells }) => O.map(A.get(cells, 1), ({ text }) => text))
          )
        )
        const rests = sharingNow.pipe(Effect.map(({ sharing }) => SharingState.guards.Shared(sharing.state)))
        yield* until({ look: Effect.andThen(turns, rests), wanted: (shared: boolean) => shared })
        yield* letsGo
        const source = yield* otherSource
        yield* runDraft(Command.cases.Stage.make({ source }))
        yield* runDraft(SharingCommand.cases.Share.make({ id: source.id }))
        yield* Queue.offer(wake, undefined)
        yield* until({ look: Effect.andThen(turns, rests), wanted: (shared: boolean) => shared })
        const sent = yield* names
        expect(sent).toHaveLength(2)
        expect(sent).toEqual(expect.arrayContaining([O.some("Oak"), O.some("Elm")]))
      }).pipe(Effect.scoped)
    )
  )
})
