/**
 * The page starts the reader worker by an address in a string the type-check does not read: a stale one breaks every
 * upload in a build, or the first on a cold dev server. This holds that the address names the worker's entry file as
 * it is in the source, as a module worker, and that the stream of its messages ends on its last word and ends the
 * worker with it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"

import { ReadMessage } from "@inventory/catalog-web/Reading/Reader.rules"
import { ReadRequest } from "@inventory/catalog-web/Reading/values/ReadRequest.value"

import { reader } from "../../src/Reading/Reader.browser.ts"

/** Every worker entry of the package's source, by its address: what Vite finds as a file. */
const entries = A.map(R.keys(import.meta.glob("../../src/**/*.main.ts")), (path) => new URL(path, import.meta.url).href)

/** What a worker is told by the page: its messages, as the browser hands them. */
type Told = (event: { readonly data: unknown }) => void

/** A worker the page started, as the browser would build it: what it was handed, asked and told, and its ends. */
class StandInWorker {
  readonly url: string
  readonly options: unknown
  readonly asked = MutableRef.make<ReadonlyArray<unknown>>([])
  readonly told = MutableRef.make(O.none<Told>())
  readonly terminations = MutableRef.make(0)
  constructor(url: URL, options: unknown) {
    this.url = url.href
    this.options = options
    started.push(this)
  }
  set onmessage(handler: Told) {
    MutableRef.set(this.told, O.some(handler))
  }
  set onerror(_handler: unknown) {}
  postMessage(message: unknown) {
    MutableRef.update(this.asked, A.append(message))
  }
  terminate() {
    MutableRef.increment(this.terminations)
  }
}

/** Each worker the page started, in order. */
const started: Array<StandInWorker> = []

describe("the reader worker, started from the page", () => {
  it.effect(
    "keeps reading through bad progress and closes once on an invalid reply",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      Object.assign(globalThis, { Worker: StandInWorker })
      started.length = 0
      const file = new File(["a"], "sample.csv")
      const reading = yield* Stream.runCollect(reader(ReadRequest.make({ file, sheet: O.none() }))).pipe(
        Effect.forkChild({ startImmediately: true })
      )
      yield* Effect.repeat(Effect.yieldNow, { until: () => A.isReadonlyArrayNonEmpty(started), times: 100 })
      const [worker] = started
      assertDefined(worker)
      const sent = worker.told.pipe(
        MutableRef.get,
        O.map((tell) => {
          tell({ data: ReadMessage.Progress({ rowsRead: 3, rowsAbout: 12, exact: false }) })
          tell({ data: ReadMessage.Progress({ rowsRead: -1, rowsAbout: null, exact: true }) })
          tell({ data: ReadMessage.Progress({ rowsRead: 4, rowsAbout: 10, exact: true }) })
          tell({ data: R.remove(ReadMessage.Chunk({ seq: 0, rows: [] }), "rows") })
          return true
        })
      )
      assertSome(sent, true)
      const messages = yield* Fiber.join(reading)
      expect(messages).toEqual([
        ReadMessage.Progress({ rowsRead: 3, rowsAbout: 12, exact: false }),
        ReadMessage.Progress({ rowsRead: 3, rowsAbout: null, exact: false }),
        ReadMessage.Progress({ rowsRead: 4, rowsAbout: 10, exact: true }),
        ReadMessage.Crashed({
          message: "The file reader returned an invalid response. Choose the file again.",
          cause: []
        })
      ])
      expect(MutableRef.get(worker.terminations)).toBe(1)
    })
  )
  it.effect(
    "is the module worker at the entry beside it, asked once, and ended with the stream on its last word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      Object.assign(globalThis, { Worker: StandInWorker })
      started.length = 0
      const file = new File(["SKU\nBRK-040\n"], "items.csv")
      const reading = yield* Stream.runCollect(reader(ReadRequest.make({ file, sheet: O.none() }))).pipe(
        Effect.forkChild({ startImmediately: true })
      )
      yield* Effect.repeat(Effect.yieldNow, { until: () => A.isReadonlyArrayNonEmpty(started), times: 100 })
      const [worker] = started
      assertDefined(worker)
      expect(worker.url).toBe(new URL("../../src/Reading/Reader.main.ts", import.meta.url).href)
      expect(A.contains(entries, worker.url)).toBe(true)
      expect(worker.options).toEqual({ type: "module", name: "spreadsheet-reader" })
      expect(MutableRef.get(worker.asked)).toEqual([{ file, sheet: null }])
      const done = worker.told.pipe(
        MutableRef.get,
        O.map((told) => {
          told({ data: ReadMessage.Done() })
          return true
        })
      )
      assertSome(done, true)
      const said = yield* Fiber.join(reading)
      expect(said).toEqual([ReadMessage.Done()])
      expect(MutableRef.get(worker.terminations)).toBe(1)
    })
  )
})
