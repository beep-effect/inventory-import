/**
 * The page's first message to the private worker, as the browser copies it, and the worker's answer to one it cannot
 * read.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import { vi } from "vitest"

import { Start, Unopened } from "@inventory/catalog-local/Draft"
import { candidate } from "@inventory/catalog-local/Workspace"

import { enrollment } from "./savedDraft.ts"

afterEach(() => {
  vi.unstubAllGlobals()
})

/** What a worker would read of each start: `postMessage` copies its argument by structured clone. */
const received = (start: Start) => {
  const copies: Array<unknown> = []
  vi.stubGlobal(
    "Worker",
    class {
      postMessage(message: unknown) {
        copies.push(structuredClone(message))
      }
    }
  )
  candidate(start)
  return A.map(copies, (copy) => Start.decodeUnknownOption(copy))
}

describe("the first message to the private worker", () => {
  // Breaks when `candidate` posts the decoded value: a copied Option has lost its prototype and does not decode.
  it.each([
    ["Serve", Start.cases.Serve.make({ enrollment })],
    ["Serve with the feed", Start.cases.Serve.make({ enrollment, feed: true })],
    ["Serve as a member who may share", Start.cases.Serve.make({ enrollment, sharesAs: O.some("ada/north") })],
    ["WriteProbe", Start.cases.WriteProbe.make({ enrollment })],
    ["ReadProbe", Start.cases.ReadProbe.make({ enrollment })],
    ["LastSaveProbe", Start.cases.LastSaveProbe.make({ enrollment })]
  ])("%s arrives as the page made it", (_name, start) => {
    expect(received(start)).toStrictEqual([O.some(start)])
  })

  // Breaks when `candidate` lets the browser's failure through: its callers take none for "could not open".
  it("is none when the browser cannot start a worker", () => {
    vi.stubGlobal("Worker", undefined)
    expect(candidate(Start.cases.ReadProbe.make({ enrollment }))).toStrictEqual(O.none())
  })

  // Breaks when the worker drops a start it cannot read: the page then waits forty seconds for an owner.
  it.effect(
    "answers a start it cannot read at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answers: Array<unknown> = []
      const listener = MutableRef.make((_event: Pick<MessageEvent<unknown>, "data">): void => undefined)
      vi.stubGlobal("self", {
        set onmessage(next: typeof listener.current) {
          MutableRef.set(listener, next)
        },
        postMessage: (message: unknown) => answers.push(message)
      })
      yield* Effect.promise(() => import("../src/Database.main.ts"))
      // The copy of a decoded start, as the page once posted it.
      const unreadable: unknown = structuredClone(Start.cases.Serve.make({ enrollment }))
      expect(Start.decodeUnknownOption(unreadable)).toStrictEqual(O.none())
      MutableRef.get(listener)({ data: unreadable })
      expect(structuredClone(answers)).toStrictEqual([Unopened.make({ because: "NotOpened" }), "Unavailable"])
    })
  )
})
