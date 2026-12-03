/**
 * A screen whose code is its own chunk (`LazyScreen`, its code fetched through `screenOf`). The claims that would
 * hurt most if wrong: a chunk a deploy replaced blanks the page (no words, no way on), and the page reloads by itself,
 * losing what the browser would not keep. Each screen is drawn as React draws it on a page, `Suspense` and all, and
 * what it drew is read as text.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import * as React from "react"
import * as ReactDOMStatic from "react-dom/static"
import { onTestFinished, vi } from "vitest"

import { installPageRuntime, pageRuntime } from "@beep/browser/PageRuntime.runtime"

import { screenOf } from "@inventory/catalog-web/Catalog/LazyScreen.atoms"
import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { loadChunk } from "@inventory/client/Chunk.browser"

import { RenderBodyFailed, RenderFailed, rendered } from "../support/render.ts"

// The page's window, as far as the Reload button reaches: every reload it is asked for is kept.
const page = vi.hoisted(() => {
  const reloads: Array<string> = []
  Object.assign(globalThis, { window: { location: { reload: () => reloads.push("reload") } } })
  return { reloads }
})

/** What the platform hands back when it fails: a body whose stream fails with `reason`, so reading it rejects. */
const failing = (reason: unknown) =>
  new Response(new ReadableStream({ start: (controller) => controller.error(reason) }))

/** The screen a chunk holds, standing in for a step of the import: it draws the line it is handed. */
function MatchStand(props: { readonly line: string }) {
  return React.createElement("p", null, props.line)
}

/** Draws `element` inside a `Suspense`, waits for every chunk it asks for, and answers the markup it drew. */
const drawn = (element: React.ReactElement) =>
  rendered(React.createElement(React.Suspense, { fallback: "on its way" }, element))

/** Draws the screen `screen` loads, through `LazyScreen`, handed the line "Match the columns". */
const drawnLazily = (screen: Effect.Effect<React.ComponentType<{ readonly line: string }>, ChunkNotLoaded>) =>
  drawn(React.createElement(LazyScreen<{ readonly line: string }>, { screen, props: { line: "Match the columns" } }))

/** The stand-in drawn as it is, with no chunk. */
const matchStand = React.createElement(MatchStand, { line: "Match the columns" })

describe("a lazy screen", () => {
  it.live(
    "draws its screen once the chunk is here",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const html = yield* drawnLazily(loadChunk(() => new Response("{}").json()).pipe(Effect.as(MatchStand)))
      expect(Str.includes("Match the columns")(html)).toBe(true)
    })
  )

  it.live(
    "draws the newer-version words and the Reload button where its chunk did not load, and never reloads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderFailed | RenderBodyFailed, Scope.Scope> {
      const screen = loadChunk(() =>
        failing(new DOMException("Failed to fetch dynamically imported module", "NetworkError")).arrayBuffer()
      ).pipe(Effect.as(MatchStand))
      const warnings: Array<unknown> = []
      const previous = pageRuntime()
      const runtime = ManagedRuntime.make(
        Logger.layer([
          Logger.make(({ logLevel, message }) => {
            if (logLevel === "Warn") warnings.push(message)
          })
        ])
      )
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
      )
      installPageRuntime(runtime)
      const html = yield* drawnLazily(screen)
      expect(Str.includes("A newer version is out")(html)).toBe(true)
      expect(Str.includes("Reload to carry on.")(html)).toBe(true)
      expect(html).toMatch(/<button[^>]*>Reload<\/button>/)
      expect(Str.includes("Match the columns")(html)).toBe(false)
      expect(page.reloads).toEqual([])
      expect(warnings).toEqual([["A screen's code did not load"]])
    })
  )

  it("fetches each screen's code once, keyed by the screen as its module declares it", () => {
    // Two screens of two modules, each with its own import, as the steps and the pages are declared.
    const matchStep = loadChunk(() => new Response("{}").json()).pipe(Effect.as(MatchStand))
    const reviewStep = loadChunk(() => new Response("{}").json()).pipe(Effect.as(MatchStand))
    expect(screenOf(matchStep)).toBe(screenOf(matchStep))
    expect(screenOf(reviewStep)).not.toBe(screenOf(matchStep))
  })
})

vi.mock("react-dom/static", { spy: true })

it.live(
  "keeps render rejection and body-read rejection in their own error channels",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const reason = new DOMException("Render failed", "InvalidStateError")
    const prerender = vi.mocked(ReactDOMStatic.prerender)
    prerender.mockRejectedValueOnce(reason)
    const renderError = yield* Effect.flip(drawn(matchStand))
    assertTrue(S.is(RenderFailed)(renderError))
    expect(renderError.cause).toBe(reason)

    const read = vi.spyOn(Response.prototype, "text")
    onTestFinished(() => {
      read.mockRestore()
    })
    const body = failing(reason)
    read.mockImplementationOnce(body.text.bind(body))
    const bodyError = yield* Effect.flip(drawn(matchStand))
    assertTrue(S.is(RenderBodyFailed)(bodyError))
    expect(bodyError.cause).toBe(reason)
  })
)

it.live(
  "aborts React's signal when a suspended render is interrupted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const prerender = vi.mocked(ReactDOMStatic.prerender)
    prerender.mockClear()
    const started = yield* Deferred.make<void>()
    const Waiting = React.lazy(() => {
      Deferred.doneUnsafe(started, Effect.void)
      return import("../support/lazyTestScreen.ts")
    })
    const fiber = yield* Effect.forkChild(drawn(React.createElement(Waiting)), { startImmediately: true })
    yield* Deferred.await(started)
    const signal = prerender.mock.calls[0]?.[1]?.signal
    expect(signal?.aborted).toBe(false)
    yield* Fiber.interrupt(fiber)
    expect(signal?.aborted).toBe(true)
  })
)
