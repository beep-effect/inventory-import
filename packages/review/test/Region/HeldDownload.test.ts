/**
 * The download of the rows not imported says each failure in the app's words (answer 9): a writer chunk that did not
 * load says a newer version is out with Reload, a defect is logged once with its cause and said as one, and an
 * interruption says nothing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Logger from "effect/Logger"

import { toast } from "sonner"
import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import type { HeldWriter } from "@inventory/review/Region/HeldDownload.browser"
import { HeldWriterNotLoaded, saveHeldRows } from "@inventory/review/Region/HeldDownload.browser"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"

const held = { views: [], columns: [], problemKinds: [], words: defaultReviewWords }

const lines: Array<{ readonly level: string; readonly message: unknown }> = []
const logger = Logger.make(({ logLevel, message }) => {
  if (logLevel === "Warn" || logLevel === "Error") lines.push({ level: logLevel, message })
})

/** Each toast.error call, with its title, sentence and button, and no toast drawn. */
const toasts = () => vi.spyOn(toast, "error").mockImplementation(() => 1)

layer(Logger.layer([logger]))("the download of the rows not imported (answer 9)", (it) => {
  it.effect(
    "a writer chunk that did not load says a newer version is out, with Reload",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        lines.length = 0
        const said = toasts()
        yield* saveHeldRows({
          fileName: "not-imported.csv",
          held,
          writer: Effect.fail(
            HeldWriterNotLoaded.make({ cause: new TypeError("Failed to fetch dynamically imported module") })
          )
        })
        expect(said).toHaveBeenCalledTimes(1)
        const call = said.mock.calls[0]
        assertDefined(call)
        const [title, options] = call
        expect(title).toBe("A newer version is out")
        expect(options).toMatchObject({ description: "Reload to carry on.", action: { label: "Reload" } })
        expect(A.map(lines, (line) => line.level)).toEqual(["Warn"])
      },
      Effect.ensuring(Effect.sync(() => vi.restoreAllMocks()))
    )
  )

  it.effect(
    "a writer that fails is logged once with its cause and said as a failure on our side",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        lines.length = 0
        const said = toasts()
        const writer: HeldWriter = {
          heldCsv: () => throwInTest(new RangeError("A reason cell would not write"))
        }
        yield* saveHeldRows({
          fileName: "not-imported.csv",
          held,
          writer: Effect.succeed(writer)
        })
        expect(said).toHaveBeenCalledTimes(1)
        expect(said.mock.calls[0]?.[0]).toBe("Something went wrong on our side")
        expect(A.map(lines, (line) => line.level)).toEqual(["Error"])
      },
      Effect.ensuring(Effect.sync(() => vi.restoreAllMocks()))
    )
  )

  it.effect(
    "an interrupted download says nothing",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        lines.length = 0
        const said = toasts()
        const fiber = yield* Effect.forkChild(
          saveHeldRows({
            fileName: "not-imported.csv",
            held,
            writer: Effect.never
          }),
          { startImmediately: true }
        )
        yield* Fiber.interrupt(fiber)
        expect(said).not.toHaveBeenCalled()
        expect(lines).toEqual([])
      },
      Effect.ensuring(Effect.sync(() => vi.restoreAllMocks()))
    )
  )
})
